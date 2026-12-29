import { spawn } from 'node:child_process';
import fs from 'node:fs';

const query = JSON.parse(process.env.SUPERDASH_QUERY || '{}');
const kind = query.file === 'access' ? 'access' : 'error';
const realPath = kind === 'access' ? '/var/log/nginx/access.log' : '/var/log/nginx/error.log';

if (process.platform === 'linux' && fs.existsSync(realPath)) {
  const child = spawn('tail', ['-n', '40', '-f', realPath], { stdio: 'inherit' });
  child.on('exit', (c) => process.exit(c ?? 0));
} else {
  const samples =
    kind === 'access'
      ? [
          '10.0.1.8 - - "GET /api/health HTTP/2.0" 200 42 "2ms" api.superdash.dev',
          '10.0.1.15 - - "POST /api/deploy HTTP/2.0" 200 184 "19ms" api.superdash.dev',
          '10.0.1.8 - - "GET /assets/index.js HTTP/2.0" 200 48210 "4ms" app.superdash.dev',
          '10.0.1.22 - - "GET /docs/getting-started HTTP/2.0" 200 12400 "3ms" docs.superdash.dev',
        ]
      : [
          '[notice] signal process started (nginx 1.24.0)',
          '[notice] start worker processes (4 workers active)',
          '[info] SSL session cache ready for api.superdash.dev',
          '[info] upstream 127.0.0.1:3000 keepalive healthy',
        ];

  const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
  for (const s of samples) {
    process.stdout.write(`${ts()} ${s}\n`);
  }
  let i = 0;
  setInterval(() => {
    const line = samples[i % samples.length];
    i++;
    process.stdout.write(`${ts()} ${line}\n`);
  }, 2200);
}
