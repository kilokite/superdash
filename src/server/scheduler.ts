import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {
  describeCronZh,
  getNextRunDates,
  getZonedParts,
  isValidTimeZone,
  matchesCronParts,
  parseCron,
} from './cron.js';
import { buildSpawnSpec, resolveActionScript } from './gateway.js';
import type { TaskManager } from './tasks.js';
import type {
  PanelInfo,
  PanelMeta,
  PanelScheduleDecl,
  ScheduleItem,
  ScheduleLastStatus,
  TaskRecord,
} from './types.js';

const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const DEFAULT_TIMEOUT_SEC = 1800; // 30 min max safety guard

interface PersistedScheduleState {
  enabled?: boolean;
  cron?: string;
  lastRunAt?: string | null;
  lastTaskId?: string | null;
  lastStatus?: ScheduleLastStatus;
  lastDurationMs?: number | null;
  lastExitCode?: number | null;
  runCount?: number;
}

interface SchedulesStoreFile {
  timezone: string;
  items: Record<string, PersistedScheduleState>;
}

interface DeclaredScheduleEntry {
  key: string;
  panel: string;
  decl: PanelScheduleDecl;
  scriptFile: string | null;
  scriptExt: string | null;
  scriptPath: string | null;
}

export class ScheduleManager {
  private rootDir: string;
  private panelsDir: string;
  private storeFile: string;
  private tasks: TaskManager;
  private store: SchedulesStoreFile;
  private declared = new Map<string, DeclaredScheduleEntry>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastEvaluatedMinuteKey = '';
  public readonly events = new EventEmitter();

  constructor(rootDir: string, panelsDir: string, dataDir: string, tasks: TaskManager) {
    this.rootDir = rootDir;
    this.panelsDir = panelsDir;
    fs.mkdirSync(dataDir, { recursive: true });
    this.storeFile = path.join(dataDir, 'schedules.json');
    this.tasks = tasks;
    this.store = this.loadStore();
    this.reloadDeclarations();

    // Sync task completion status back into schedule run metadata
    this.tasks.events.on('task_updated', (record: TaskRecord) => {
      if (!record.scheduleId) return;
      const key = `${record.panel}:${record.scheduleId}`;
      const state = this.store.items[key] || {};
      let changed = false;

      if (record.status === 'running') {
        if (state.lastTaskId !== record.id) {
          state.lastTaskId = record.id;
          state.lastRunAt = record.startedAt;
          state.lastStatus = 'running';
          changed = true;
        }
      } else {
        if (state.lastTaskId === record.id || !state.lastTaskId) {
          state.lastTaskId = record.id;
          state.lastStatus = record.status;
          state.lastDurationMs = record.durationMs;
          state.lastExitCode = record.exitCode;
          changed = true;
        }
      }

      if (changed) {
        this.store.items[key] = state;
        this.saveStore();
        this.events.emit('schedules_changed');
      }
    });
  }

  private loadStore(): SchedulesStoreFile {
    const defaultTz =
      process.env.SUPERDASH_TZ ||
      process.env.TZ ||
      'Asia/Shanghai';
    const fallbackTz = isValidTimeZone(defaultTz) ? defaultTz : 'UTC';

    try {
      if (!fs.existsSync(this.storeFile)) {
        return { timezone: fallbackTz, items: {} };
      }
      const parsed = JSON.parse(fs.readFileSync(this.storeFile, 'utf8')) as Partial<SchedulesStoreFile>;
      const tz = parsed.timezone && isValidTimeZone(parsed.timezone) ? parsed.timezone : fallbackTz;
      const items = parsed.items && typeof parsed.items === 'object' ? parsed.items : {};
      // Clean up stale "running" status left over from a server restart
      for (const st of Object.values(items)) {
        if (st && st.lastStatus === 'running') {
          st.lastStatus = 'failed';
        }
      }
      return { timezone: tz, items };
    } catch {
      return { timezone: fallbackTz, items: {} };
    }
  }

  private saveStore(): void {
    try {
      fs.writeFileSync(this.storeFile, JSON.stringify(this.store, null, 2), 'utf8');
    } catch {
      // ignore persistence errors
    }
  }

  public getTimezone(): string {
    return this.store.timezone;
  }

  public setTimezone(tz: string): string {
    const trimmed = String(tz || '').trim();
    if (!isValidTimeZone(trimmed)) {
      throw new Error(`无效时区: ${trimmed}`);
    }
    this.store.timezone = trimmed;
    this.lastEvaluatedMinuteKey = '';
    this.saveStore();
    this.events.emit('schedules_changed');
    return trimmed;
  }

  public reloadDeclarations(): void {
    const next = new Map<string, DeclaredScheduleEntry>();
    if (fs.existsSync(this.panelsDir)) {
      const dirs = fs.readdirSync(this.panelsDir, { withFileTypes: true });
      for (const dir of dirs) {
        if (!dir.isDirectory() || dir.name.startsWith('.')) continue;
        const panelId = dir.name;
        const metaPath = path.join(this.panelsDir, panelId, 'meta.json');
        if (!fs.existsSync(metaPath)) continue;

        let meta: PanelMeta = {};
        try {
          meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as PanelMeta;
        } catch {
          continue;
        }
        if (!Array.isArray(meta.schedules)) continue;

        for (const rawDecl of meta.schedules) {
          if (!rawDecl || typeof rawDecl !== 'object') continue;
          const id = String(rawDecl.id || '').trim();
          const name = String(rawDecl.name || '').trim();
          const action = String(rawDecl.action || '').trim();
          const cron = String(rawDecl.cron || '').trim();
          if (!SAFE_ID.test(id) || !name || !SAFE_ID.test(action) || !cron) continue;

          const key = `${panelId}:${id}`;
          if (next.has(key)) continue;

          const resolved = resolveActionScript(this.panelsDir, panelId, action);
          next.set(key, {
            key,
            panel: panelId,
            decl: {
              id,
              name,
              description: rawDecl.description ? String(rawDecl.description) : '',
              action,
              cron,
              enabled: Boolean(rawDecl.enabled),
              body: rawDecl.body,
              query: rawDecl.query,
              lock: rawDecl.lock ? String(rawDecl.lock).trim() : undefined,
              timeoutSec:
                typeof rawDecl.timeoutSec === 'number' && rawDecl.timeoutSec > 0
                  ? Math.min(7200, Math.round(rawDecl.timeoutSec))
                  : DEFAULT_TIMEOUT_SEC,
            },
            scriptFile: resolved?.fileName ?? null,
            scriptExt: resolved?.ext ?? null,
            scriptPath: resolved?.filePath ?? null,
          });
        }
      }
    }

    this.declared = next;
    this.events.emit('schedules_changed');
  }

  public start(): void {
    if (this.tickTimer) return;
    // Mark current minute as evaluated on startup so restarting mid-minute doesn't immediately double-fire
    this.lastEvaluatedMinuteKey = getZonedParts(new Date(), this.store.timezone).minuteKey;

    this.tickTimer = setInterval(() => {
      this.tick();
    }, 10_000);
    this.tickTimer.unref();
  }

  public stop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private tick(): void {
    const now = new Date();
    const parts = getZonedParts(now, this.store.timezone);
    if (parts.minuteKey === this.lastEvaluatedMinuteKey) return;
    this.lastEvaluatedMinuteKey = parts.minuteKey;

    for (const entry of this.declared.values()) {
      const persisted = this.store.items[entry.key] || {};
      const enabled = persisted.enabled !== undefined ? persisted.enabled : Boolean(entry.decl.enabled);
      if (!enabled) continue;
      if (!entry.scriptPath || !entry.scriptExt) continue;

      const cronExpr = persisted.cron || entry.decl.cron;
      try {
        const parsed = parseCron(cronExpr);
        if (matchesCronParts(parsed, parts)) {
          this.triggerEntry(entry, 'schedule');
        }
      } catch {
        // invalid cron skipped safely
      }
    }
  }

  private buildScheduleItem(entry: DeclaredScheduleEntry, panelMap: Map<string, PanelInfo>): ScheduleItem {
    const persisted = this.store.items[entry.key] || {};
    const panelInfo = panelMap.get(entry.panel);
    const defaultCron = entry.decl.cron;
    const cron = persisted.cron || defaultCron;
    const enabled = persisted.enabled !== undefined ? persisted.enabled : Boolean(entry.decl.enabled);
    const lock = entry.decl.lock || `sched:${entry.panel}:${entry.decl.id}`;

    let cronValid = true;
    let cronError: string | undefined;
    let nextRuns: string[] = [];
    try {
      parseCron(cron);
      nextRuns = getNextRunDates(cron, 3, new Date(), this.store.timezone).map((d) => d.toISOString());
    } catch (err) {
      cronValid = false;
      cronError = err instanceof Error ? err.message : 'Cron 表达式无效';
    }

    const lockedTask = this.tasks.getLockedTask(lock);
    const runningTaskId = lockedTask && lockedTask.status === 'running' ? lockedTask.id : null;

    return {
      key: entry.key,
      id: entry.decl.id,
      panel: entry.panel,
      panelName: panelInfo?.name || entry.panel,
      panelIconUrl: panelInfo?.iconUrl ?? null,
      panelIconName: panelInfo?.iconName ?? null,
      panelIconColor: panelInfo?.iconColor || 'charcoal',
      name: entry.decl.name,
      description: entry.decl.description || '',
      action: entry.decl.action,
      scriptFile: entry.scriptFile,
      scriptMissing: !entry.scriptPath,
      defaultCron,
      cron,
      cronLabel: cronValid ? describeCronZh(cron) : '表达式无效',
      cronCustomized: Boolean(persisted.cron && persisted.cron !== defaultCron),
      cronValid,
      cronError,
      defaultEnabled: Boolean(entry.decl.enabled),
      enabled,
      lock,
      timeoutSec: entry.decl.timeoutSec ?? DEFAULT_TIMEOUT_SEC,
      hasBody:
        entry.decl.body !== undefined &&
        entry.decl.body !== null &&
        (typeof entry.decl.body === 'string'
          ? entry.decl.body.trim().length > 0
          : Object.keys(entry.decl.body).length > 0),
      nextRuns,
      runningTaskId,
      lastRunAt: persisted.lastRunAt ?? null,
      lastTaskId: persisted.lastTaskId ?? null,
      lastStatus: runningTaskId ? 'running' : (persisted.lastStatus ?? null),
      lastDurationMs: persisted.lastDurationMs ?? null,
      lastExitCode: persisted.lastExitCode ?? null,
      runCount: persisted.runCount ?? 0,
    };
  }

  public listSchedules(panels: PanelInfo[], filterPanel?: string): ScheduleItem[] {
    const panelMap = new Map(panels.map((p) => [p.id, p]));
    const items: ScheduleItem[] = [];
    for (const entry of this.declared.values()) {
      if (filterPanel && entry.panel !== filterPanel) continue;
      items.push(this.buildScheduleItem(entry, panelMap));
    }
    return items.sort((a, b) => {
      const pa = panelMap.get(a.panel)?.order ?? 100;
      const pb = panelMap.get(b.panel)?.order ?? 100;
      return pa - pb || a.panel.localeCompare(b.panel) || a.name.localeCompare(b.name);
    });
  }

  public updateSchedule(
    panelId: string,
    scheduleId: string,
    patch: { enabled?: boolean; cron?: string; resetCron?: boolean },
    panels: PanelInfo[]
  ): ScheduleItem {
    const key = `${panelId}:${scheduleId}`;
    const entry = this.declared.get(key);
    if (!entry) {
      throw new Error(`未找到定时任务 ${key}`);
    }

    const state = { ...(this.store.items[key] || {}) };

    if (typeof patch.enabled === 'boolean') {
      state.enabled = patch.enabled;
    }

    if (patch.resetCron) {
      delete state.cron;
    } else if (typeof patch.cron === 'string') {
      const normalized = patch.cron.trim().replace(/\s+/g, ' ');
      parseCron(normalized); // throws clear Chinese error on invalid cron
      if (normalized === entry.decl.cron) {
        delete state.cron;
      } else {
        state.cron = normalized;
      }
    }

    this.store.items[key] = state;
    this.saveStore();
    this.events.emit('schedules_changed');

    const panelMap = new Map(panels.map((p) => [p.id, p]));
    return this.buildScheduleItem(entry, panelMap);
  }

  private triggerEntry(
    entry: DeclaredScheduleEntry,
    source: 'schedule' | 'manual'
  ): { task: TaskRecord; conflict?: boolean } {
    const resolved = resolveActionScript(this.panelsDir, entry.panel, entry.decl.action);
    if (!resolved) {
      throw new Error(`找不到脚本 panels/${entry.panel}/actions/${entry.decl.action}`);
    }

    const lock = entry.decl.lock || `sched:${entry.panel}:${entry.decl.id}`;
    const stdinBody =
      entry.decl.body === undefined || entry.decl.body === null
        ? ''
        : typeof entry.decl.body === 'string'
          ? entry.decl.body
          : JSON.stringify(entry.decl.body);

    const spec = buildSpawnSpec(resolved, {
      panelId: entry.panel,
      actionName: entry.decl.action,
      method: 'POST',
      query: { ...(entry.decl.query || {}), async: '1' },
      rootDir: this.rootDir,
      panelsDir: this.panelsDir,
      stdinBody,
    });

    const result = this.tasks.startAsyncTask(
      {
        panel: entry.panel,
        action: entry.decl.action,
        scriptFile: resolved.fileName,
        method: 'POST',
        endpoint: `CRON /p/${entry.panel}/api/${entry.decl.action}`,
        lock,
        label: entry.decl.name,
        trigger: source === 'schedule' ? 'schedule' : 'manual',
        scheduleId: entry.decl.id,
        timeoutMs: (entry.decl.timeoutSec ?? DEFAULT_TIMEOUT_SEC) * 1000,
      },
      spec
    );

    const state = { ...(this.store.items[entry.key] || {}) };
    if (result.conflict) {
      if (source === 'schedule') {
        state.lastRunAt = new Date().toISOString();
        state.lastStatus = 'skipped';
        this.store.items[entry.key] = state;
        this.saveStore();
        this.events.emit('schedules_changed');
      }
      return result;
    }

    state.lastRunAt = result.task.startedAt;
    state.lastTaskId = result.task.id;
    state.lastStatus = 'running';
    state.runCount = (state.runCount ?? 0) + 1;
    this.store.items[entry.key] = state;
    this.saveStore();
    this.events.emit('schedules_changed');
    return result;
  }

  public runNow(panelId: string, scheduleId: string): { task: TaskRecord; conflict?: boolean } {
    const key = `${panelId}:${scheduleId}`;
    const entry = this.declared.get(key);
    if (!entry) {
      throw new Error(`未找到定时任务 ${key}`);
    }
    return this.triggerEntry(entry, 'manual');
  }
}
