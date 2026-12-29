import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { AuthService, readPromptConfig, writePromptConfig } from './auth.js';
import type { PromptConfig } from './types.js';
import { handleGatewayRequest } from './gateway.js';
import { describeCronZh, getNextRunDates, parseCron } from './cron.js';
import { PanelRegistry } from './panels.js';
import { ScheduleManager } from './scheduler.js';
import { getSystemInfo } from './system.js';
import { TaskManager } from './tasks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Support both tsx (src/server) and compiled (dist/server)
const ROOT_DIR = path.resolve(__dirname, '../..');
const PANELS_DIR = path.resolve(process.env.SUPERDASH_PANELS_DIR || path.join(ROOT_DIR, 'panels'));
const DATA_DIR = path.resolve(process.env.SUPERDASH_DATA_DIR || path.join(ROOT_DIR, 'data'));
const SHARED_DIR = path.join(ROOT_DIR, 'public', 'shared');
const WEB_DIST_DIR = path.join(ROOT_DIR, 'dist', 'web');
const AGENT_DOC_PATH = path.join(ROOT_DIR, 'AGENT.md');

const PORT = Number(process.env.PORT || 3100);
const HOST = process.env.HOST || '0.0.0.0';

const app = Fastify({ logger: false });
const auth = new AuthService(ROOT_DIR);
const registry = new PanelRegistry(ROOT_DIR, PANELS_DIR);
const tasks = new TaskManager(DATA_DIR);
const scheduler = new ScheduleManager(ROOT_DIR, PANELS_DIR, DATA_DIR, tasks);
registry.startWatching();
registry.events.on('panels_changed', () => {
  scheduler.reloadDeclarations();
});
scheduler.start();

// MIME types for panel static assets
const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// --- Auth routes (always accessible) ---
app.get('/api/auth/me', async (req) => {
  return {
    authEnabled: auth.isAuthEnabled(),
    authSource: auth.getAuthSource(),
    authenticated: auth.isAuthenticated(req),
  };
});

app.post('/api/auth/login', async (req, reply) => {
  const ip = req.ip || 'unknown';
  const limit = auth.checkRateLimit(ip);
  if (!limit.allowed) {
    reply.code(429).send({
      ok: false,
      error: `尝试次数过多，请 ${limit.retryAfterSec ?? 60} 秒后再试`,
    });
    return;
  }

  const body = (req.body || {}) as { password?: string };
  if (!auth.verifyPassword(String(body.password || ''))) {
    auth.recordFailedAttempt(ip);
    reply.code(401).send({ ok: false, error: '密码不正确' });
    return;
  }
  auth.clearAttempts(ip);
  auth.setAuthCookie(reply);
  reply.send({ ok: true });
});

app.post('/api/auth/logout', async (_req, reply) => {
  auth.clearAuthCookie(reply);
  reply.send({ ok: true });
});

// Set, update, or clear hashed password in config.json (requires active auth if already enabled)
app.post('/api/auth/password', async (req, reply) => {
  if (!auth.isAuthenticated(req)) {
    reply.code(401).send({ ok: false, error: '请先登录' });
    return;
  }

  const body = (req.body || {}) as {
    currentPassword?: string;
    newPassword?: string;
    clear?: boolean;
  };

  if (auth.isAuthEnabled()) {
    if (!auth.verifyPassword(String(body.currentPassword || ''))) {
      reply.code(403).send({ ok: false, error: '当前密码不正确' });
      return;
    }
  }

  if (body.clear) {
    auth.setPassword(null);
    auth.clearAuthCookie(reply);
    reply.send({
      ok: true,
      authEnabled: auth.isAuthEnabled(),
      authSource: auth.getAuthSource(),
    });
    return;
  }

  const next = String(body.newPassword || '');
  if (next.length < 4) {
    reply.code(400).send({ ok: false, error: '密码长度至少为 4 位' });
    return;
  }

  auth.setPassword(next);
  auth.setAuthCookie(reply);
  reply.send({
    ok: true,
    authEnabled: auth.isAuthEnabled(),
    authSource: auth.getAuthSource(),
  });
});

// --- Guard all protected API and panel routes ---
app.addHook('preHandler', async (req, reply) => {
  const url = req.url;
  const isProtected =
    (url.startsWith('/api/') && !url.startsWith('/api/auth/')) || url.startsWith('/p/');
  if (isProtected && !auth.isAuthenticated(req)) {
    const wantsHtml =
      url.startsWith('/p/') &&
      !url.includes('/api/') &&
      String(req.headers.accept || '').includes('text/html');
    if (wantsHtml) {
      reply.redirect('/');
      return reply;
    }
    reply.code(401).send({ error: 'Unauthorized' });
    return reply;
  }
});

// --- Global SSE Event Bus (hot-reload panels + live task updates) ---
app.get('/api/events', (req, reply) => {
  reply.hijack();
  const res = reply.raw;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const push = (event: string, data: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  push('connected', { ts: Date.now() });

  const onPanelsChanged = () => push('panels_changed', { ts: Date.now() });
  const onTaskUpdated = (task: unknown) => push('task_updated', task);
  const onTasksCleared = () => push('tasks_cleared', { ts: Date.now() });
  const onSchedulesChanged = () => push('schedules_changed', { ts: Date.now() });

  registry.events.on('panels_changed', onPanelsChanged);
  tasks.events.on('task_updated', onTaskUpdated);
  tasks.events.on('tasks_cleared', onTasksCleared);
  scheduler.events.on('schedules_changed', onSchedulesChanged);

  const ping = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, 20000);

  req.raw.on('close', () => {
    clearInterval(ping);
    registry.events.off('panels_changed', onPanelsChanged);
    tasks.events.off('task_updated', onTaskUpdated);
    tasks.events.off('tasks_cleared', onTasksCleared);
    scheduler.events.off('schedules_changed', onSchedulesChanged);
  });
});

// --- Core System & Panel APIs ---
app.get('/api/system', async () => getSystemInfo(PANELS_DIR, AGENT_DOC_PATH, auth.isAuthEnabled()));

app.get('/api/prompt-config', async () => {
  return { config: readPromptConfig(auth.getConfigFilePath()) };
});

app.put('/api/prompt-config', async (req) => {
  const body = (req.body || {}) as Partial<PromptConfig>;
  const config = writePromptConfig(auth.getConfigFilePath(), body);
  return { ok: true, config };
});

app.get('/api/agent-doc', async () => {
  try {
    const content = fs.readFileSync(AGENT_DOC_PATH, 'utf8');
    return { path: AGENT_DOC_PATH, content };
  } catch {
    return { path: AGENT_DOC_PATH, content: '# AGENT.md 未找到\n\n请在项目根目录创建 AGENT.md。' };
  }
});

app.get('/api/panels', async () => {
  const panels = await registry.scanPanels();
  return { panels, panelsDir: PANELS_DIR };
});

app.post('/api/panels/rescan', async () => {
  registry.clearStatusCache();
  scheduler.reloadDeclarations();
  const panels = await registry.scanPanels();
  registry.events.emit('panels_changed');
  return { ok: true, panels };
});

// --- Panel-Declared Scheduled Tasks APIs ---
app.get('/api/schedules', async (req) => {
  const q = (req.query || {}) as { panel?: string };
  const panels = await registry.scanPanels();
  return {
    schedules: scheduler.listSchedules(panels, q.panel),
    timezone: scheduler.getTimezone(),
    serverTime: new Date().toISOString(),
  };
});

app.put('/api/schedules/timezone', async (req, reply) => {
  const body = (req.body || {}) as { timezone?: string };
  try {
    const timezone = scheduler.setTimezone(String(body.timezone || ''));
    return { ok: true, timezone };
  } catch (err) {
    reply.code(400).send({ ok: false, error: err instanceof Error ? err.message : '无效时区' });
  }
});

app.post('/api/schedules/preview-cron', async (req) => {
  const body = (req.body || {}) as { cron?: string };
  const expr = String(body.cron || '').trim();
  const timezone = scheduler.getTimezone();
  try {
    const parsed = parseCron(expr);
    const nextRuns = getNextRunDates(parsed.raw, 3, new Date(), timezone).map((d) => d.toISOString());
    return {
      valid: true,
      label: describeCronZh(parsed.raw),
      nextRuns,
      timezone,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Cron 表达式无效',
      timezone,
    };
  }
});

app.patch('/api/schedules/:panel/:id', async (req, reply) => {
  const { panel, id } = req.params as { panel: string; id: string };
  const body = (req.body || {}) as { enabled?: boolean; cron?: string; resetCron?: boolean };
  try {
    const panels = await registry.scanPanels();
    const schedule = scheduler.updateSchedule(panel, id, body, panels);
    return { ok: true, schedule };
  } catch (err) {
    reply.code(400).send({ ok: false, error: err instanceof Error ? err.message : '更新定时任务失败' });
  }
});

app.post('/api/schedules/:panel/:id/run', async (req, reply) => {
  const { panel, id } = req.params as { panel: string; id: string };
  try {
    const { task, conflict } = scheduler.runNow(panel, id);
    if (conflict) {
      reply.code(409).send({
        ok: false,
        conflict: true,
        taskId: task.id,
        task,
        error: '该定时任务当前正在运行中',
      });
      return;
    }
    reply.code(202).send({ ok: true, taskId: task.id, task });
  } catch (err) {
    reply.code(400).send({ ok: false, error: err instanceof Error ? err.message : '执行定时任务失败' });
  }
});

// --- Unified Background Task APIs ---
app.get('/api/tasks', async (req) => {
  const q = (req.query || {}) as { panel?: string; status?: string };
  return { tasks: tasks.listTasks(q) };
});

app.get('/api/tasks/:id', async (req, reply) => {
  const { id } = req.params as { id: string };
  const task = tasks.getTask(id);
  if (!task) {
    reply.code(404).send({ error: 'Task not found' });
    return;
  }
  return { task };
});

app.get('/api/tasks/:id/stream', (req, reply) => {
  const { id } = req.params as { id: string };
  tasks.streamTask(id, req, reply);
});

app.post('/api/tasks/:id/cancel', async (req, reply) => {
  const { id } = req.params as { id: string };
  const task = tasks.cancelTask(id);
  if (!task) {
    reply.code(404).send({ error: 'Task not found' });
    return;
  }
  return { ok: true, task };
});

app.delete('/api/tasks/completed', async () => {
  const removed = tasks.clearCompleted();
  return { ok: true, removed };
});

// --- Script Gateway for AI-authored Panels (/p/:panel/api/:action) ---
app.all('/p/:panel/api/:action', async (req, reply) => {
  await handleGatewayRequest(req, reply, {
    rootDir: ROOT_DIR,
    panelsDir: PANELS_DIR,
    tasks,
  });
});

// --- Serve AI-authored Panel Static HTML & Assets (/p/:panel/*) ---
app.get('/p/:panel', async (req, reply) => {
  const { panel } = req.params as { panel: string };
  reply.redirect(`/p/${encodeURIComponent(panel)}/`);
});

function servePanelFile(panelId: string, relPath: string, reply: import('fastify').FastifyReply) {
  if (!/^[a-zA-Z0-9_-]+$/.test(panelId)) {
    reply.code(400).send('Invalid panel name');
    return;
  }
  const cleanRel = relPath.replace(/^\/+/, '') || 'index.html';
  // Block direct access to server-side actions scripts
  if (cleanRel === 'actions' || cleanRel.startsWith('actions/')) {
    reply.code(403).send('Forbidden');
    return;
  }

  const baseDir = path.resolve(PANELS_DIR, panelId);
  const fullPath = path.resolve(baseDir, cleanRel);
  if (!fullPath.startsWith(baseDir + path.sep) && fullPath !== baseDir) {
    reply.code(403).send('Forbidden');
    return;
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    reply.code(404).send('Not found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  reply.header('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
  reply.header('Cache-Control', 'no-cache');
  reply.send(fs.createReadStream(fullPath));
}

app.get('/p/:panel/', async (req, reply) => {
  const { panel } = req.params as { panel: string };
  servePanelFile(panel, 'index.html', reply);
  return reply;
});

app.get('/p/:panel/*', async (req, reply) => {
  const params = req.params as { panel: string; '*': string };
  servePanelFile(params.panel, params['*'] || 'index.html', reply);
  return reply;
});

// --- Optional shared stylesheet for AI panels (/shared/panel.css) ---
if (fs.existsSync(SHARED_DIR)) {
  await app.register(fastifyStatic, {
    root: SHARED_DIR,
    prefix: '/shared/',
    decorateReply: false,
  });
}

// --- Built React Shell (Production single-port serving) ---
if (fs.existsSync(WEB_DIST_DIR)) {
  await app.register(fastifyStatic, {
    root: WEB_DIST_DIR,
    prefix: '/',
  });

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.url.startsWith('/p/')) {
      reply.code(404).send({ error: 'Not found' });
      return;
    }
    const indexPath = path.join(WEB_DIST_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      reply.type('text/html; charset=utf-8').send(fs.createReadStream(indexPath));
      return;
    }
    reply.code(404).send('Run npm run build first');
  });
}

const shutdown = async () => {
  scheduler.stop();
  await registry.stopWatching();
  await app.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: PORT, host: HOST });
console.log(`SuperDash running at http://localhost:${PORT}`);
console.log(`Watching panels directory: ${PANELS_DIR}`);
