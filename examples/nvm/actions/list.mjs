import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const nvmDir = process.env.NVM_DIR || path.join(os.homedir(), '.nvm');
const nvmVersionsDir = path.join(nvmDir, 'versions', 'node');
const dataDir = path.join(process.env.SUPERDASH_ROOT_DIR || process.cwd(), 'data');
const previewFile = path.join(dataDir, 'nvm-preview.json');

function loadPreview() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(previewFile)) {
    const initial = {
      defaultVersion: 'v20.18.1',
      versions: [
        { version: 'v20.18.1', lts: true, npm: '10.8.2' },
        { version: 'v18.20.4', lts: true, npm: '10.7.0' },
        { version: 'v16.20.2', lts: false, npm: '8.19.4' },
      ],
    };
    fs.writeFileSync(previewFile, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  return JSON.parse(fs.readFileSync(previewFile, 'utf8'));
}

if (process.platform !== 'win32' && fs.existsSync(nvmVersionsDir)) {
  const dirs = fs
    .readdirSync(nvmVersionsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith('v'))
    .map((d) => d.name)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

  const defaultAlias = path.join(nvmDir, 'alias', 'default');
  let defaultVersion = dirs[0] || process.version;
  if (fs.existsSync(defaultAlias)) {
    const raw = fs.readFileSync(defaultAlias, 'utf8').trim();
    const matched = dirs.find((v) => v.startsWith(raw.startsWith('v') ? raw : `v${raw}`));
    if (matched) defaultVersion = matched;
  }

  console.log(
    JSON.stringify({
      mode: 'live',
      status: 'running',
      statusText: '运行中',
      version: `默认 ${defaultVersion}`,
      defaultVersion,
      versions: dirs.map((v) => ({ version: v, lts: false, npm: '已内置' })),
    })
  );
} else {
  const state = loadPreview();
  console.log(
    JSON.stringify({
      mode: 'preview',
      status: 'running',
      statusText: '运行中',
      version: `默认 ${state.defaultVersion}`,
      defaultVersion: state.defaultVersion,
      versions: state.versions,
    })
  );
}
