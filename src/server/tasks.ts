import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { TaskRecord, TaskStatus, TaskTrigger } from './types.js';

const MAX_HISTORY = 60;

// Strip common ANSI escape sequences for clean browser display
function stripAnsi(str: string): string {
  // eslint-disable-next-line no-control-regex
  return str.replace(/\x1B\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\r/g, '\n');
}

function extractProgress(chunk: string): number | null {
  const explicit = chunk.match(/PROGRESS\s*:\s*(\d{1,3})/i);
  if (explicit) {
    return Math.max(0, Math.min(100, Number(explicit[1])));
  }
  const matches = [...chunk.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g)];
  if (matches.length > 0) {
    const last = Number(matches[matches.length - 1][1]);
    if (!Number.isNaN(last) && last >= 0 && last <= 100) {
      return Math.round(last);
    }
  }
  return null;
}

export interface SpawnSpec {
  command: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdinBody?: string;
}

export class TaskManager {
  private tasksDir: string;
  private indexFile: string;
  private tasks: TaskRecord[] = [];
  private activeProcesses = new Map<string, ChildProcess>();
  private activeTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
  private activeLocks = new Map<string, string>(); // lockKey -> taskId
  private streams = new Map<string, EventEmitter>();
  public readonly events = new EventEmitter();

  constructor(dataDir: string) {
    this.tasksDir = path.join(dataDir, 'tasks');
    this.indexFile = path.join(this.tasksDir, 'tasks.json');
    fs.mkdirSync(this.tasksDir, { recursive: true });
    this.loadHistory();
  }

  private loadHistory(): void {
    try {
      if (!fs.existsSync(this.indexFile)) return;
      const raw = JSON.parse(fs.readFileSync(this.indexFile, 'utf8')) as TaskRecord[];
      this.tasks = raw.map((t) =>
        t.status === 'running'
          ? { ...t, status: 'failed', endedAt: new Date().toISOString(), pid: null }
          : t
      );
      this.saveHistory();
    } catch {
      this.tasks = [];
    }
  }

  private saveHistory(): void {
    try {
      if (this.tasks.length > MAX_HISTORY) {
        const removed = this.tasks.splice(MAX_HISTORY);
        for (const r of removed) {
          const lf = this.getLogPath(r.id);
          if (fs.existsSync(lf)) fs.unlinkSync(lf);
        }
      }
      fs.writeFileSync(this.indexFile, JSON.stringify(this.tasks, null, 2), 'utf8');
    } catch {
      // ignore persistence errors
    }
  }

  public getLogPath(taskId: string): string {
    return path.join(this.tasksDir, `${taskId}.log`);
  }

  public listTasks(filter?: { panel?: string; status?: string }): TaskRecord[] {
    return this.tasks.filter((t) => {
      if (filter?.panel && t.panel !== filter.panel) return false;
      if (filter?.status && t.status !== filter.status) return false;
      return true;
    });
  }

  public getTask(id: string): TaskRecord | undefined {
    return this.tasks.find((t) => t.id === id);
  }

  public getLockedTask(lockKey: string): TaskRecord | undefined {
    const id = this.activeLocks.get(lockKey);
    return id ? this.getTask(id) : undefined;
  }

  public recordSyncRun(input: {
    panel: string;
    action: string;
    scriptFile: string;
    method: string;
    endpoint: string;
    exitCode: number;
    durationMs: number;
    output: string;
  }): TaskRecord {
    const id = `tsk_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date();
    const record: TaskRecord = {
      id,
      panel: input.panel,
      action: input.action,
      scriptFile: input.scriptFile,
      method: input.method,
      endpoint: input.endpoint,
      mode: 'sync',
      trigger: 'manual',
      status: input.exitCode === 0 ? 'success' : 'failed',
      progress: 100,
      exitCode: input.exitCode,
      pid: null,
      startedAt: new Date(now.getTime() - input.durationMs).toISOString(),
      endedAt: now.toISOString(),
      durationMs: input.durationMs,
    };
    fs.writeFileSync(this.getLogPath(id), stripAnsi(input.output), 'utf8');
    this.tasks.unshift(record);
    this.saveHistory();
    this.events.emit('task_updated', record);
    return record;
  }

  private killChildGroup(child: ChildProcess): void {
    if (!child.pid) return;
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        process.kill(-child.pid, 'SIGTERM');
        setTimeout(() => {
          try {
            if (child.pid) process.kill(-child.pid, 'SIGKILL');
          } catch {
            // already exited
          }
        }, 2500).unref();
      }
    } catch {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
    }
  }

  public startAsyncTask(
    meta: {
      panel: string;
      action: string;
      scriptFile: string;
      method: string;
      endpoint: string;
      lock?: string;
      label?: string;
      trigger?: TaskTrigger;
      scheduleId?: string;
      timeoutMs?: number;
    },
    spec: SpawnSpec
  ): { task: TaskRecord; conflict?: boolean } {
    if (meta.lock && this.activeLocks.has(meta.lock)) {
      const existing = this.getLockedTask(meta.lock);
      if (existing) {
        return { task: existing, conflict: true };
      }
      this.activeLocks.delete(meta.lock);
    }

    const id = `tsk_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const startedMs = Date.now();
    const logPath = this.getLogPath(id);
    fs.writeFileSync(logPath, '', 'utf8');

    const child = spawn(spec.command, spec.args, {
      cwd: spec.cwd,
      env: spec.env,
      detached: process.platform !== 'win32',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    if (spec.stdinBody !== undefined) {
      child.stdin.write(spec.stdinBody);
    }
    child.stdin.end();

    const record: TaskRecord = {
      id,
      panel: meta.panel,
      action: meta.action,
      scriptFile: meta.scriptFile,
      method: meta.method,
      endpoint: meta.endpoint,
      mode: 'async',
      trigger: meta.trigger || 'manual',
      scheduleId: meta.scheduleId,
      lock: meta.lock,
      label: meta.label,
      status: 'running',
      progress: 0,
      exitCode: null,
      pid: child.pid ?? null,
      startedAt: new Date(startedMs).toISOString(),
      endedAt: null,
      durationMs: null,
    };

    const emitter = new EventEmitter();
    this.streams.set(id, emitter);
    this.activeProcesses.set(id, child);
    if (meta.lock) this.activeLocks.set(meta.lock, id);
    this.tasks.unshift(record);
    this.saveHistory();
    this.events.emit('task_updated', record);

    const logStream = fs.createWriteStream(logPath, { flags: 'a' });

    const handleChunk = (buf: Buffer) => {
      const text = stripAnsi(buf.toString('utf8'));
      if (!text) return;
      logStream.write(text);
      emitter.emit('chunk', text);
      const pct = extractProgress(text);
      if (pct !== null && pct !== record.progress) {
        record.progress = pct;
        this.events.emit('task_updated', record);
      }
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);

    const finalize = (status: TaskStatus, exitCode: number | null) => {
      if (record.status !== 'running') return;
      const tmr = this.activeTimeouts.get(id);
      if (tmr) {
        clearTimeout(tmr);
        this.activeTimeouts.delete(id);
      }
      record.status = status;
      record.exitCode = exitCode;
      record.endedAt = new Date().toISOString();
      record.durationMs = Date.now() - startedMs;
      record.pid = null;
      if (status === 'success') record.progress = 100;

      logStream.end();
      this.activeProcesses.delete(id);
      if (meta.lock && this.activeLocks.get(meta.lock) === id) {
        this.activeLocks.delete(meta.lock);
      }
      this.saveHistory();
      emitter.emit('done', record);
      this.streams.delete(id);
      this.events.emit('task_updated', record);
    };

    if (meta.timeoutMs && meta.timeoutMs > 0) {
      const tmr = setTimeout(() => {
        if (record.status !== 'running') return;
        const msg = `\n[SuperDash] 任务执行超时 (${Math.round(meta.timeoutMs! / 1000)}s)，已自动终止\n`;
        logStream.write(msg);
        emitter.emit('chunk', msg);
        this.killChildGroup(child);
        finalize('failed', 124);
      }, meta.timeoutMs);
      tmr.unref();
      this.activeTimeouts.set(id, tmr);
    }

    child.on('error', (err) => {
      const msg = `\n[SuperDash] 启动脚本失败: ${err.message}\n`;
      logStream.write(msg);
      emitter.emit('chunk', msg);
      finalize('failed', 1);
    });

    child.on('close', (code) => {
      if (record.status === 'running') {
        finalize(code === 0 ? 'success' : 'failed', code ?? 1);
      }
    });

    return { task: record };
  }

  public cancelTask(id: string): TaskRecord | null {
    const record = this.getTask(id);
    if (!record) return null;
    if (record.status !== 'running') return record;

    const tmr = this.activeTimeouts.get(id);
    if (tmr) {
      clearTimeout(tmr);
      this.activeTimeouts.delete(id);
    }

    const child = this.activeProcesses.get(id);
    record.status = 'cancelled';
    record.endedAt = new Date().toISOString();
    record.durationMs = Date.now() - new Date(record.startedAt).getTime();

    const logPath = this.getLogPath(id);
    const note = '\n[SuperDash] 任务已被用户手动中止\n';
    try {
      fs.appendFileSync(logPath, note, 'utf8');
    } catch {
      // ignore
    }

    const emitter = this.streams.get(id);
    if (emitter) {
      emitter.emit('chunk', note);
    }

    if (child) {
      this.killChildGroup(child);
    }

    record.pid = null;
    this.activeProcesses.delete(id);
    if (record.lock && this.activeLocks.get(record.lock) === id) {
      this.activeLocks.delete(record.lock);
    }
    this.saveHistory();
    if (emitter) {
      emitter.emit('done', record);
      this.streams.delete(id);
    }
    this.events.emit('task_updated', record);
    return record;
  }

  public clearCompleted(): number {
    const before = this.tasks.length;
    const kept: TaskRecord[] = [];
    for (const t of this.tasks) {
      if (t.status === 'running') {
        kept.push(t);
      } else {
        const lf = this.getLogPath(t.id);
        if (fs.existsSync(lf)) {
          try {
            fs.unlinkSync(lf);
          } catch {
            // ignore
          }
        }
      }
    }
    this.tasks = kept;
    this.saveHistory();
    this.events.emit('tasks_cleared');
    return before - kept.length;
  }

  public streamTask(id: string, req: FastifyRequest, reply: FastifyReply): void {
    const record = this.getTask(id);
    if (!record) {
      reply.code(404).send({ error: 'Task not found' });
      return;
    }

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // 1. Send current task metadata
    sendEvent('meta', record);

    // 2. Replay historical log from disk
    const logPath = this.getLogPath(id);
    if (fs.existsSync(logPath)) {
      const existing = fs.readFileSync(logPath, 'utf8');
      if (existing) {
        sendEvent('log', { text: existing, progress: record.progress });
      }
    }

    if (record.status !== 'running') {
      sendEvent('done', record);
      res.end();
      return;
    }

    // 3. Subscribe to live updates (client disconnect NEVER kills background task)
    const emitter = this.streams.get(id);
    if (!emitter) {
      sendEvent('done', record);
      res.end();
      return;
    }

    const onChunk = (text: string) => sendEvent('log', { text, progress: record.progress });
    const onDone = (finalRecord: TaskRecord) => {
      sendEvent('done', finalRecord);
      cleanup();
      res.end();
    };
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, 15000);

    const cleanup = () => {
      clearInterval(heartbeat);
      emitter.off('chunk', onChunk);
      emitter.off('done', onDone);
    };

    emitter.on('chunk', onChunk);
    emitter.on('done', onDone);
    req.raw.on('close', cleanup);
  }
}
