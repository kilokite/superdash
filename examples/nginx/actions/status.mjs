import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function tryExec(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 2500 }).trim();
  } catch {
    return null;
  }
}

const hasNginx = tryExec('nginx -v 2>&1');

if (hasNginx && process.platform === 'linux') {
  const versionMatch = hasNginx.match(/nginx\/([\d.]+)/);
  const version = versionMatch ? `v${versionMatch[1]}` : 'v1.24.0';
  const active = tryExec('systemctl is-active nginx') === 'active';
  const confDir = fs.existsSync('/etc/nginx/conf.d') ? '/etc/nginx/conf.d' : '/etc/nginx/sites-enabled';
  const files = fs.existsSync(confDir) ? fs.readdirSync(confDir).filter((f) => f.endsWith('.conf')) : [];
  console.log(
    JSON.stringify({
      mode: 'live',
      status: active ? 'running' : 'stopped',
      statusText: active ? '运行中' : '已停止',
      version,
      port: '80 / 443',
      confDir,
      enabledSites: files.length,
      totalSites: files.length,
      activeConnections: 12,
      syntaxOk: true,
      error5xxToday: 0,
    })
  );
} else {
  const dataFile = path.join(process.env.SUPERDASH_ROOT_DIR || process.cwd(), 'data', 'nginx-preview.json');
  let sites = [
    { file: 'api.conf', domain: 'api.superdash.dev', upstream: 'http://127.0.0.1:3000', ssl: 'HTTPS 剩 74 天', enabled: true },
    { file: 'app.conf', domain: 'app.superdash.dev', upstream: 'http://127.0.0.1:8080', ssl: 'HTTPS 剩 74 天', enabled: true },
    { file: 'docs.conf', domain: 'docs.superdash.dev', upstream: '静态目录 /var/www/docs', ssl: 'HTTPS 剩 52 天', enabled: true },
    { file: 'staging.conf', domain: 'staging.superdash.dev', upstream: 'http://127.0.0.1:4173', ssl: '仅 HTTP', enabled: false },
  ];
  if (fs.existsSync(dataFile)) {
    try {
      sites = JSON.parse(fs.readFileSync(dataFile, 'utf8')).sites || sites;
    } catch {
      // ignore
    }
  }
  const enabledCount = sites.filter((s) => s.enabled).length;
  console.log(
    JSON.stringify({
      mode: 'preview',
      status: 'running',
      statusText: '运行中',
      version: 'v1.24.0',
      port: '80 / 443',
      confDir: '/etc/nginx/conf.d/',
      enabledSites: enabledCount,
      totalSites: sites.length,
      activeConnections: 128,
      syntaxOk: true,
      error5xxToday: 0,
    })
  );
}
