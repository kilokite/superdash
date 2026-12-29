import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.join(process.env.SUPERDASH_ROOT_DIR || process.cwd(), 'data');
const previewFile = path.join(dataDir, 'nginx-preview.json');

const DEFAULT_SITES = [
  {
    file: 'api.conf',
    domain: 'api.superdash.dev',
    upstream: 'http://127.0.0.1:3000',
    ssl: 'HTTPS 剩 74 天',
    enabled: true,
    content: `server {\n    listen 443 ssl http2;\n    server_name api.superdash.dev;\n\n    ssl_certificate     /etc/letsencrypt/live/api.superdash.dev/fullchain.pem;\n    ssl_certificate_key /etc/letsencrypt/live/api.superdash.dev/privkey.pem;\n\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n        proxy_set_header Host $host;\n        proxy_set_header X-Real-IP $remote_addr;\n    }\n}\n`,
  },
  {
    file: 'app.conf',
    domain: 'app.superdash.dev',
    upstream: 'http://127.0.0.1:8080',
    ssl: 'HTTPS 剩 74 天',
    enabled: true,
    content: `server {\n    listen 443 ssl http2;\n    server_name app.superdash.dev;\n\n    location / {\n        proxy_pass http://127.0.0.1:8080;\n        proxy_set_header Host $host;\n    }\n}\n`,
  },
  {
    file: 'docs.conf',
    domain: 'docs.superdash.dev',
    upstream: '静态目录 /var/www/docs',
    ssl: 'HTTPS 剩 52 天',
    enabled: true,
    content: `server {\n    listen 443 ssl http2;\n    server_name docs.superdash.dev;\n    root /var/www/docs;\n    index index.html;\n}\n`,
  },
  {
    file: 'staging.conf',
    domain: 'staging.superdash.dev',
    upstream: 'http://127.0.0.1:4173',
    ssl: '仅 HTTP',
    enabled: false,
    content: `server {\n    listen 80;\n    server_name staging.superdash.dev;\n\n    location / {\n        proxy_pass http://127.0.0.1:4173;\n    }\n}\n`,
  },
];

function loadPreview() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(previewFile)) {
    fs.writeFileSync(previewFile, JSON.stringify({ sites: DEFAULT_SITES }, null, 2), 'utf8');
    return { sites: DEFAULT_SITES };
  }
  return JSON.parse(fs.readFileSync(previewFile, 'utf8'));
}

function hasLiveNginx() {
  if (process.platform !== 'linux') return false;
  try {
    execSync('which nginx', { stdio: 'ignore' });
    return fs.existsSync('/etc/nginx/conf.d');
  } catch {
    return false;
  }
}

const method = process.env.SUPERDASH_METHOD || 'GET';
const rawStdin = fs.readFileSync(0, 'utf8').trim();
const body = rawStdin ? JSON.parse(rawStdin) : {};

if (hasLiveNginx()) {
  const dir = '/etc/nginx/conf.d';
  if (method === 'POST' && body.op === 'toggle' && body.file) {
    const clean = path.basename(body.file);
    const full = path.join(dir, clean);
    if (clean.endsWith('.conf') && fs.existsSync(full)) {
      fs.renameSync(full, `${full}.disabled`);
    } else if (clean.endsWith('.conf.disabled') && fs.existsSync(full)) {
      fs.renameSync(full, full.replace(/\.disabled$/, ''));
    }
  }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.conf') || f.endsWith('.conf.disabled'));
  const sites = files.map((file) => {
    const content = fs.readFileSync(path.join(dir, file), 'utf8');
    const domain = content.match(/server_name\s+([^;]+);/)?.[1]?.trim() || file;
    const proxy = content.match(/proxy_pass\s+([^;]+);/)?.[1]?.trim();
    const root = content.match(/root\s+([^;]+);/)?.[1]?.trim();
    const hasSsl = /ssl_certificate\s+/.test(content);
    return {
      file,
      domain,
      upstream: proxy || (root ? `静态目录 ${root}` : '自定义配置'),
      ssl: hasSsl ? 'HTTPS 已启用' : '仅 HTTP',
      enabled: file.endsWith('.conf'),
    };
  });
  console.log(JSON.stringify({ mode: 'live', sites }));
} else {
  const state = loadPreview();
  if (method === 'POST' && body.op === 'toggle' && body.file) {
    const target = state.sites.find((s) => s.file === body.file);
    if (target) {
      target.enabled = !target.enabled;
      fs.writeFileSync(previewFile, JSON.stringify(state, null, 2), 'utf8');
    }
  }
  console.log(
    JSON.stringify({
      mode: 'preview',
      sites: state.sites.map(({ content: _c, ...rest }) => rest),
    })
  );
}
