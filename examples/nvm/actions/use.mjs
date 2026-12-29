import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rawStdin = fs.readFileSync(0, 'utf8').trim();
const body = rawStdin ? JSON.parse(rawStdin) : {};
const ver = String(body.version || '').trim();
if (!/^v?\d+(\.\d+){0,2}$/.test(ver)) {
  console.error('无效版本号');
  process.exit(1);
}
const normalized = ver.startsWith('v') ? ver : `v${ver}`;
const nvmSh = path.join(process.env.NVM_DIR || path.join(os.homedir(), '.nvm'), 'nvm.sh');

if (process.platform !== 'win32' && fs.existsSync(nvmSh)) {
  const out = execSync(`bash -lc 'source "${nvmSh}" && nvm alias default "${normalized}"'`, {
    encoding: 'utf8',
  });
  console.log(out.trim() || `default -> ${normalized}`);
} else {
  const previewFile = path.join(process.env.SUPERDASH_ROOT_DIR || process.cwd(), 'data', 'nvm-preview.json');
  const state = JSON.parse(fs.readFileSync(previewFile, 'utf8'));
  state.defaultVersion = normalized;
  fs.writeFileSync(previewFile, JSON.stringify(state, null, 2), 'utf8');
  console.log(`default -> ${normalized}`);
}
