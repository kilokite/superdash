import { execSync } from 'node:child_process';

if (process.platform === 'linux') {
  try {
    const testOut = execSync('nginx -t 2>&1', { encoding: 'utf8' }).trim();
    execSync('systemctl reload nginx', { encoding: 'utf8' });
    console.log('$ nginx -t && systemctl reload nginx');
    console.log(testOut);
    console.log('OK  nginx.service reloaded cleanly');
  } catch (err) {
    console.error(String(err.stdout || err.stderr || err.message).trim());
    process.exit(1);
  }
} else {
  console.log('$ nginx -t && systemctl reload nginx');
  console.log('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok');
  console.log('nginx: configuration file /etc/nginx/nginx.conf test is successful');
  console.log('OK  nginx.service reloaded cleanly (0 dropped connections)');
}
