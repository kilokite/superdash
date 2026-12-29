import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const examplesDir = path.join(rootDir, 'examples');
const panelsDir = path.join(rootDir, 'panels');

const cmd = process.argv[2] || 'add';

if (cmd === 'add') {
  fs.mkdirSync(panelsDir, { recursive: true });
  const items = fs.readdirSync(examplesDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  for (const item of items) {
    const src = path.join(examplesDir, item.name);
    const dst = path.join(panelsDir, item.name);
    fs.cpSync(src, dst, { recursive: true, force: true });
    console.log(`Added example panel: panels/${item.name}/`);
  }
} else if (cmd === 'clear') {
  if (fs.existsSync(panelsDir)) {
    for (const entry of fs.readdirSync(panelsDir, { withFileTypes: true })) {
      if (entry.name === '.gitkeep') continue;
      fs.rmSync(path.join(panelsDir, entry.name), { recursive: true, force: true });
      console.log(`Removed: panels/${entry.name}`);
    }
  }
} else {
  console.error('Usage: node scripts/examples.mjs [add|clear]');
  process.exit(1);
}
