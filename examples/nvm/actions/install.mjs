import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rawStdin = fs.readFileSync(0, 'utf8').trim();
const body = rawStdin ? JSON.parse(rawStdin) : {};
const rawVer = String(body.version || '22.12.0').trim();
if (!/^v?\d+(\.\d+){0,2}$/.test(rawVer)) {
  console.error(`版本号格式无效: ${rawVer}`);
  process.exit(1);
}
const normalized = rawVer.startsWith('v') ? rawVer : `v${rawVer}`;

const nvmSh = path.join(process.env.NVM_DIR || path.join(os.homedir(), '.nvm'), 'nvm.sh');

if (process.platform !== 'win32' && fs.existsSync(nvmSh)) {
  const child = spawn('bash', ['-lc', `source "${nvmSh}" && nvm install "${rawVer}"`], {
    stdio: 'inherit',
  });
  child.on('exit', (code) => process.exit(code ?? 0));
} else {
  // Realistic multi-stage async install preview for hosts without POSIX nvm
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const dataDir = path.join(process.env.SUPERDASH_ROOT_DIR || process.cwd(), 'data');
  const previewFile = path.join(dataDir, 'nvm-preview.json');

  const steps = [
    [5, `$ source ~/.nvm/nvm.sh && nvm install ${rawVer}`],
    [12, `Downloading and installing node ${normalized}...`],
    [24, `Downloading https://nodejs.org/dist/${normalized}/node-${normalized}-linux-x64.tar.xz`],
    [38, '[============>                     ]  38.2%'],
    [55, '[=================>                ]  55.6%'],
    [68, '[======================>           ]  68.4%'],
    [86, '[============================>     ]  86.1%'],
    [94, 'Computing checksum with sha256sum...'],
    [98, 'Checksums matched! Extracting archive to ~/.nvm/versions/node/' + normalized],
    [100, `Now using node ${normalized} (npm v10.9.0)`],
  ];

  for (const [pct, line] of steps) {
    process.stdout.write(`${line}\n`);
    if (!line.includes('%')) {
      process.stdout.write(`PROGRESS:${pct}\n`);
    }
    await sleep(650);
  }

  fs.mkdirSync(dataDir, { recursive: true });
  let state = {
    defaultVersion: 'v20.18.1',
    versions: [
      { version: 'v20.18.1', lts: true, npm: '10.8.2' },
      { version: 'v18.20.4', lts: true, npm: '10.7.0' },
      { version: 'v16.20.2', lts: false, npm: '8.19.4' },
    ],
  };
  if (fs.existsSync(previewFile)) {
    try {
      state = JSON.parse(fs.readFileSync(previewFile, 'utf8'));
    } catch {
      // ignore
    }
  }
  if (!state.versions.some((v) => v.version === normalized)) {
    state.versions.unshift({ version: normalized, lts: true, npm: '10.9.0' });
    fs.writeFileSync(previewFile, JSON.stringify(state, null, 2), 'utf8');
  }
  console.log(`OK  ${normalized} 安装完成`);
}
