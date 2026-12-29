import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { SpawnSpec, TaskManager } from './tasks.js';

const SAFE_NAME = /^[a-zA-Z0-9_-]+$/;
const EXTENSIONS =
  process.platform === 'win32'
    ? ['.mjs', '.js', '.ps1', '.py', '.sh']
    : ['.sh', '.mjs', '.js', '.py'];

export function resolveActionScript(
  panelsDir: string,
  panelId: string,
  actionName: string
): { filePath: string; fileName: string; ext: string } | null {
  if (!SAFE_NAME.test(panelId) || !SAFE_NAME.test(actionName)) return null;
  const actionsDir = path.join(panelsDir, panelId, 'actions');
  if (!fs.existsSync(actionsDir)) return null;

  for (const ext of EXTENSIONS) {
    const candidate = path.join(actionsDir, `${actionName}${ext}`);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return { filePath: candidate, fileName: `${actionName}${ext}`, ext };
    }
  }
  return null;
}

export function buildSpawnSpec(
  script: { filePath: string; ext: string },
  opts: {
    panelId: string;
    actionName: string;
    method: string;
    query: Record<string, unknown>;
    rootDir: string;
    panelsDir: string;
    stdinBody?: string;
  }
): SpawnSpec {
  let command: string;
  let args: string[];

  switch (script.ext) {
    case '.mjs':
    case '.js':
      command = process.execPath;
      args = [script.filePath];
      break;
    case '.sh':
      command = 'bash';
      args = [script.filePath];
      break;
    case '.py':
      command = process.platform === 'win32' ? 'python' : 'python3';
      args = [script.filePath];
      break;
    case '.ps1':
      command = 'powershell';
      args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script.filePath];
      break;
    default:
      command = script.filePath;
      args = [];
  }

  return {
    command,
    args,
    cwd: path.join(opts.panelsDir, opts.panelId),
    env: {
      ...process.env,
      SUPERDASH_PANEL: opts.panelId,
      SUPERDASH_ACTION: opts.actionName,
      SUPERDASH_METHOD: opts.method,
      SUPERDASH_QUERY: JSON.stringify(opts.query || {}),
      SUPERDASH_PANEL_DIR: path.join(opts.panelsDir, opts.panelId),
      SUPERDASH_ROOT_DIR: opts.rootDir,
    },
    stdinBody: opts.stdinBody,
  };
}

export async function runQuickScript(
  script: { filePath: string; ext: string },
  opts: {
    panelId: string;
    actionName: string;
    method: string;
    query: Record<string, unknown>;
    rootDir: string;
    panelsDir: string;
    stdinBody?: string;
    timeoutMs?: number;
  }
): Promise<{ exitCode: number; stdout: string; stderr: string; durationMs: number }> {
  const spec = buildSpawnSpec(script, opts);
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const start = Date.now();

  return new Promise((resolve) => {
    const child = spawn(spec.command, spec.args, {
      cwd: spec.cwd,
      env: spec.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    if (spec.stdinBody !== undefined) {
      child.stdin.write(spec.stdinBody);
    }
    child.stdin.end();

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve({
        exitCode: 124,
        stdout,
        stderr: `${stderr}\n[SuperDash] 脚本执行超时 (${Math.round(timeoutMs / 1000)}s)`,
        durationMs: Date.now() - start,
      });
    }, timeoutMs);

    child.stdout.on('data', (d: Buffer) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d: Buffer) => {
      stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: 1,
        stdout,
        stderr: err.message,
        durationMs: Date.now() - start,
      });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: code ?? 1,
        stdout,
        stderr,
        durationMs: Date.now() - start,
      });
    });
  });
}

export async function handleGatewayRequest(
  req: FastifyRequest,
  reply: FastifyReply,
  ctx: { rootDir: string; panelsDir: string; tasks: TaskManager }
): Promise<void> {
  const params = req.params as { panel: string; action: string };
  const query = (req.query || {}) as Record<string, string | undefined>;
  const { panel, action } = params;

  const resolved = resolveActionScript(ctx.panelsDir, panel, action);
  if (!resolved) {
    reply.code(404).send({
      ok: false,
      error: `未找到脚本 panels/${panel}/actions/${action}.{sh,mjs,js,py}`,
    });
    return;
  }

  let stdinBody = '';
  if (req.body !== undefined && req.body !== null) {
    stdinBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  }

  const endpoint = `${req.method} /p/${panel}/api/${action}${
    query.async === '1' ? '?async=1' : query.stream === '1' ? '?stream=1' : ''
  }`;

  // Mode 1: Background Async Task (?async=1)
  if (query.async === '1' || query.async === 'true') {
    const spec = buildSpawnSpec(resolved, {
      panelId: panel,
      actionName: action,
      method: req.method,
      query,
      rootDir: ctx.rootDir,
      panelsDir: ctx.panelsDir,
      stdinBody,
    });
    const { task, conflict } = ctx.tasks.startAsyncTask(
      {
        panel,
        action,
        scriptFile: resolved.fileName,
        method: req.method,
        endpoint,
        lock: query.lock,
        label: query.label,
      },
      spec
    );
    if (conflict) {
      reply.code(409).send({
        ok: false,
        conflict: true,
        taskId: task.id,
        status: task.status,
        task,
        message: '已有相同锁定任务正在后台运行',
      });
      return;
    }
    reply.code(202).send({
      ok: true,
      taskId: task.id,
      status: task.status,
      task,
    });
    return;
  }

  // Mode 2: Live Stream (?stream=1) — kills child when browser disconnects
  if (query.stream === '1' || query.stream === 'true') {
    const spec = buildSpawnSpec(resolved, {
      panelId: panel,
      actionName: action,
      method: req.method,
      query,
      rootDir: ctx.rootDir,
      panelsDir: ctx.panelsDir,
      stdinBody,
    });

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const child = spawn(spec.command, spec.args, {
      cwd: spec.cwd,
      env: spec.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    if (stdinBody) child.stdin.write(stdinBody);
    child.stdin.end();

    const writeChunk = (buf: Buffer) => {
      if (res.writableEnded) return;
      const text = buf.toString('utf8');
      res.write(`data: ${JSON.stringify({ text })}\n\n`);
    };

    child.stdout.on('data', writeChunk);
    child.stderr.on('data', writeChunk);
    child.on('close', (code) => {
      if (!res.writableEnded) {
        res.write(`event: done\ndata: ${JSON.stringify({ exitCode: code ?? 0 })}\n\n`);
        res.end();
      }
    });
    child.on('error', (err) => {
      if (!res.writableEnded) {
        res.write(`event: error\ndata: ${JSON.stringify({ error: err.message })}\n\n`);
        res.end();
      }
    });

    req.raw.on('close', () => {
      try {
        if (process.platform === 'win32' && child.pid) {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          child.kill('SIGTERM');
        }
      } catch {
        // ignore
      }
    });
    return;
  }

  // Mode 3: Sync Execution (default)
  const result = await runQuickScript(resolved, {
    panelId: panel,
    actionName: action,
    method: req.method,
    query,
    rootDir: ctx.rootDir,
    panelsDir: ctx.panelsDir,
    stdinBody,
  });

  // Record mutating actions (POST/PUT/DELETE or ?record=1) into recent activity log
  const shouldRecord = req.method !== 'GET' || query.record === '1';
  let taskId: string | undefined;
  if (shouldRecord) {
    const combinedOutput = [result.stdout, result.stderr].filter(Boolean).join('\n');
    const rec = ctx.tasks.recordSyncRun({
      panel,
      action,
      scriptFile: resolved.fileName,
      method: req.method,
      endpoint,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      output: combinedOutput || `(exit ${result.exitCode})`,
    });
    taskId = rec.id;
  }

  const trimmed = result.stdout.trim();
  if (result.exitCode === 0) {
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        reply.send(parsed);
        return;
      } catch {
        // fall through to plain structured response
      }
    }
    reply.send({
      ok: true,
      exitCode: 0,
      durationMs: result.durationMs,
      taskId,
      stdout: result.stdout,
      stderr: result.stderr,
    });
    return;
  }

  reply.code(500).send({
    ok: false,
    exitCode: result.exitCode,
    durationMs: result.durationMs,
    taskId,
    stdout: result.stdout,
    stderr: result.stderr,
  });
}
