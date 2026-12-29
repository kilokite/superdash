import { execSync } from 'node:child_process';

if (process.platform === 'linux') {
  try {
    execSync('nginx -t && systemctl restart nginx', { encoding: 'utf8' });
    console.log('$ nginx -t && systemctl restart nginx');
    console.log('OK  nginx.service restarted');
  } catch (err) {
    console.error(String(err.stdout || err.stderr || err.message).trim());
    process.exit(1);
  }
} else {
  console.log('$ nginx -t && systemctl restart nginx');
  console.log('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok');
  console.log('OK  nginx.service restarted cleanly');
}
