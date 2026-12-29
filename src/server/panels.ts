import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import { resolveActionScript, runQuickScript } from './gateway.js';
import type { PanelInfo, PanelMeta, ServiceStatus } from './types.js';

const ACTION_EXTS = new Set(['.sh', '.mjs', '.js', '.py', '.ps1']);
const ICON_FILE_EXTS = new Set(['.svg', '.png', '.webp', '.ico', '.jpg', '.jpeg']);
const NAMED_ICON_COLORS = new Set(['charcoal', 'orange', 'blue', 'green', 'violet', 'rose', 'teal', 'amber', 'none', 'transparent']);
const FALLBACK_COLORS = ['charcoal', 'orange', 'blue', 'green', 'violet', 'teal'];

function pickDefaultIconColor(panelId: string): string {
  const lower = panelId.toLowerCase();
  if (lower.includes('nginx') || lower.includes('caddy') || lower.includes('proxy') || lower.includes('traefik')) return 'charcoal';
  if (lower.includes('nvm') || lower.includes('node') || lower.includes('npm') || lower.includes('build')) return 'orange';
  if (lower.includes('postgres') || lower.includes('mysql') || lower.includes('db') || lower.includes('docker') || lower.includes('redis')) return 'blue';
  if (lower.includes('monitor') || lower.includes('health') || lower.includes('log') || lower.includes('green')) return 'green';
  let hash = 0;
  for (let i = 0; i < panelId.length; i++) {
    hash = (hash * 31 + panelId.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

function resolveIconColor(raw: string | undefined, panelId: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (NAMED_ICON_COLORS.has(trimmed.toLowerCase())) return trimmed.toLowerCase();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  }
  return pickDefaultIconColor(panelId);
}

function resolvePanelIcon(panelDir: string, panelId: string, rawIcon?: string): { iconUrl: string | null; iconName: string | null } {
  const candidates: string[] = [];
  if (typeof rawIcon === 'string' && rawIcon.trim()) {
    const trimmed = rawIcon.trim();
    const ext = path.extname(trimmed).toLowerCase();
    if (ICON_FILE_EXTS.has(ext) && !trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      candidates.push(trimmed.replace(/^\.?\//, ''));
    }
  }
  candidates.push('icon.svg', 'icon.png', 'icon.webp');

  const resolvedBase = path.resolve(panelDir);
  for (const rel of candidates) {
    const full = path.resolve(panelDir, rel);
    if (!full.startsWith(resolvedBase + path.sep)) continue;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      const mtime = Math.floor(fs.statSync(full).mtimeMs);
      const safeRel = rel.split(/[\\/]/).map(encodeURIComponent).join('/');
      return {
        iconUrl: `/p/${encodeURIComponent(panelId)}/${safeRel}?v=${mtime}`,
        iconName: null,
      };
    }
  }

  if (typeof rawIcon === 'string' && rawIcon.trim()) {
    return { iconUrl: null, iconName: rawIcon.trim().slice(0, 48) };
  }
  return { iconUrl: null, iconName: null };
}

interface CachedStatus {
  status: ServiceStatus;
  statusText: string;
  version?: string;
  port?: string;
  checkedAt: number;
}

export class PanelRegistry {
  private rootDir: string;
  private panelsDir: string;
  private watcher: FSWatcher | null = null;
  private statusCache = new Map<string, CachedStatus>();
  public readonly events = new EventEmitter();

  constructor(rootDir: string, panelsDir: string) {
    this.rootDir = rootDir;
    this.panelsDir = panelsDir;
    fs.mkdirSync(this.panelsDir, { recursive: true });
  }

  public startWatching(): void {
    if (this.watcher) return;
    let debounceTimer: NodeJS.Timeout | null = null;

    const trigger = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        this.statusCache.clear();
        this.events.emit('panels_changed');
      }, 250);
    };

    this.watcher = chokidar.watch(this.panelsDir, {
      ignoreInitial: true,
      depth: 2,
      ignored: /(^|[/\\])\../,
    });
    this.watcher.on('add', trigger);
    this.watcher.on('change', trigger);
    this.watcher.on('unlink', trigger);
    this.watcher.on('addDir', trigger);
    this.watcher.on('unlinkDir', trigger);
  }

  public async stopWatching(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
  }

  public clearStatusCache(): void {
    this.statusCache.clear();
  }

  private readHtmlTitle(htmlPath: string): string | null {
    try {
      const head = fs.readFileSync(htmlPath, 'utf8').slice(0, 4096);
      const match = head.match(/<title[^>]*>([^<]+)<\/title>/i);
      return match?.[1]?.trim() || null;
    } catch {
      return null;
    }
  }

  private listActionNames(panelDir: string): string[] {
    const actionsDir = path.join(panelDir, 'actions');
    if (!fs.existsSync(actionsDir)) return [];
    try {
      const entries = fs.readdirSync(actionsDir, { withFileTypes: true });
      const names = new Set<string>();
      for (const e of entries) {
        if (!e.isFile()) continue;
        const ext = path.extname(e.name).toLowerCase();
        if (ACTION_EXTS.has(ext)) {
          names.add(path.basename(e.name, ext));
        }
      }
      return [...names].sort();
    } catch {
      return [];
    }
  }

  private async probeStatus(panelId: string, statusAction?: string): Promise<CachedStatus> {
    const cached = this.statusCache.get(panelId);
    if (cached && Date.now() - cached.checkedAt < 8000) {
      return cached;
    }

    const actionName = statusAction || 'status';
    const script = resolveActionScript(this.panelsDir, panelId, actionName);
    if (!script) {
      const fallback: CachedStatus = {
        status: 'running',
        statusText: '已就绪',
        checkedAt: Date.now(),
      };
      this.statusCache.set(panelId, fallback);
      return fallback;
    }

    const res = await runQuickScript(script, {
      panelId,
      actionName,
      method: 'GET',
      query: {},
      rootDir: this.rootDir,
      panelsDir: this.panelsDir,
      timeoutMs: 3500,
    });

    let result: CachedStatus = {
      status: res.exitCode === 0 ? 'running' : 'stopped',
      statusText: res.exitCode === 0 ? '运行中' : '未运行',
      checkedAt: Date.now(),
    };

    const trimmed = res.stdout.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as {
          status?: ServiceStatus;
          statusText?: string;
          version?: string;
          port?: string;
          running?: boolean;
        };
        if (parsed.status) result.status = parsed.status;
        else if (typeof parsed.running === 'boolean') {
          result.status = parsed.running ? 'running' : 'stopped';
        }
        if (parsed.statusText) result.statusText = parsed.statusText;
        if (parsed.version) result.version = parsed.version;
        if (parsed.port) result.port = parsed.port;
      } catch {
        // keep default
      }
    }

    this.statusCache.set(panelId, result);
    return result;
  }

  public async scanPanels(): Promise<PanelInfo[]> {
    if (!fs.existsSync(this.panelsDir)) return [];
    const entries = fs.readdirSync(this.panelsDir, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.'));

    const panels = await Promise.all(
      dirs.map(async (dir): Promise<PanelInfo | null> => {
        const panelDir = path.join(this.panelsDir, dir.name);
        const entryPath = path.join(panelDir, 'index.html');
        if (!fs.existsSync(entryPath)) return null;

        let meta: PanelMeta = {};
        const metaPath = path.join(panelDir, 'meta.json');
        if (fs.existsSync(metaPath)) {
          try {
            meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as PanelMeta;
          } catch {
            // ignore malformed meta.json
          }
        }

        const actions = this.listActionNames(panelDir);
        const stat = fs.statSync(entryPath);
        const probed = await this.probeStatus(dir.name, meta.statusAction);
        const { iconUrl, iconName } = resolvePanelIcon(panelDir, dir.name, meta.icon);
        const iconColor = resolveIconColor(meta.iconColor, dir.name);

        return {
          id: dir.name,
          name: meta.name || this.readHtmlTitle(entryPath) || dir.name,
          description: meta.description || `自定义服务管理面板，位于 panels/${dir.name}/`,
          category: (meta.category || dir.name).toUpperCase().slice(0, 28),
          port: probed.port || meta.port || '',
          version: probed.version || meta.version || '',
          order: typeof meta.order === 'number' ? meta.order : 100,
          path: `panels/${dir.name}/`,
          entryFile: `panels/${dir.name}/index.html`,
          iconUrl,
          iconName,
          iconColor,
          actionsCount: actions.length,
          actions,
          schedulesCount: Array.isArray(meta.schedules) ? meta.schedules.length : 0,
          status: probed.status,
          statusText: probed.statusText,
          updatedAt: stat.mtime.toISOString(),
        };
      })
    );

    return panels
      .filter((p): p is PanelInfo => p !== null)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }
}
