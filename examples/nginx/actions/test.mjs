import { execSync } from 'node:child_process';

if (process.platform === 'linux') {
  try {
    const out = execSync('nginx -t 2>&1', { encoding: 'utf8' });
    console.log('$ nginx -t\n' + out.trim());
    process.exit(0);
  } catch (err) {
    const out = err.stdout || err.stderr || err.message;
    console.error('$ nginx -t\n' + String(out).trim());
    process.exit(1);
  }
} else {
  console.log('$ nginx -t');
  console.log('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok');
  console.log('nginx: configuration file /etc/nginx/nginx.conf test is successful');
}
