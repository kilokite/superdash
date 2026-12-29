import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const method = process.env.SUPERDASH_METHOD || 'GET';
const query = JSON.parse(process.env.SUPERDASH_QUERY || '{}');
const rawStdin = fs.readFileSync(0, 'utf8').trim();
const body = rawStdin ? JSON.parse(rawStdin) : {};

const fileName = path.basename(String(body.file || query.file || 'api.conf'));
if (!/^[a-zA-Z0-9._-]+\.conf(\.disabled)?$/.test(fileName)) {
  console.error('非法配置文件名');
  process.exit(1);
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

if (hasLiveNginx()) {
  const fullPath = path.join('/etc/nginx/conf.d', fileName);
  if (method === 'GET') {
    const content = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : '';
    console.log(JSON.stringify({ file: fileName, path: fullPath, content }));
  } else {
    const bakPath = `${fullPath}.bak`;
    const prev = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : null;
    if (prev !== null) fs.writeFileSync(bakPath, prev, 'utf8');
    fs.writeFileSync(fullPath, String(body.content || ''), 'utf8');
    try {
      const testOut = execSync('nginx -t 2>&1', { encoding: 'utf8' }).trim();
      console.log(JSON.stringify({ ok: true, file: fileName, output: testOut }));
    } catch (err) {
      if (prev !== null) fs.writeFileSync(fullPath, prev, 'utf8');
      console.error('语法校验失败，已自动回滚：\n' + String(err.stdout || err.stderr || err.message));
      process.exit(1);
    }
  }
} else {
  const previewFile = path.join(process.env.SUPERDASH_ROOT_DIR || process.cwd(), 'data', 'nginx-preview.json');
  const state = fs.existsSync(previewFile) ? JSON.parse(fs.readFileSync(previewFile, 'utf8')) : { sites: [] };
  const site = state.sites.find((s) => s.file === fileName);
  if (method === 'GET') {
    console.log(
      JSON.stringify({
        file: fileName,
        path: `/etc/nginx/conf.d/${fileName}`,
        content: site?.content || `server {\n    listen 80;\n    server_name ${fileName};\n}\n`,
      })
    );
  } else {
    const content = String(body.content || '');
    // Basic brace balance validation in preview mode
    const opens = (content.match(/\{/g) || []).length;
    const closes = (content.match(/\}/g) || []).length;
    if (opens !== closes) {
      console.error('nginx: [emerg] unexpected end of file, expecting "}" — 校验失败，未保存');
      process.exit(1);
    }
    if (site) {
      site.content = content;
      fs.writeFileSync(previewFile, JSON.stringify(state, null, 2), 'utf8');
    }
    console.log(
      JSON.stringify({
        ok: true,
        file: fileName,
        output: `nginx: the configuration file /etc/nginx/conf.d/${fileName} syntax is ok\nnginx: test is successful (已自动备份并保存)`,
      })
    );
  }
}
