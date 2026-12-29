import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.resolve(process.env.SUPERDASH_CONFIG || path.join(rootDir, 'config.json'));

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function readConfig() {
  try {
    if (!fs.existsSync(configPath)) return {};
    return JSON.parse(fs.readFileSync(configPath, 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeConfig(password) {
  const cfg = readConfig();
  cfg.auth = {
    passwordHash: password ? hashPassword(password) : '',
    sessionSecret: crypto.randomBytes(32).toString('hex'),
  };
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600,
  });
  try {
    fs.chmodSync(configPath, 0o600);
  } catch {
    // ignore on Windows
  }
}

function promptHidden(label) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const origWrite = rl._writeToOutput;
    rl._writeToOutput = function (str) {
      if (str.includes('\r') || str.includes('\n')) {
        origWrite.call(this, str);
      } else if (str.startsWith(label)) {
        origWrite.call(this, label);
      } else {
        origWrite.call(this, '*');
      }
    };
    rl.question(label, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

const arg = process.argv[2];

if (arg === '--help' || arg === '-h') {
  console.log('Usage:');
  console.log('  npm run set-password                 # 交互式设置管理密码（写入 config.json）');
  console.log('  npm run set-password -- "<password>" # 直接设置管理密码');
  console.log('  npm run set-password -- --clear      # 清除密码保护（恢复免密模式）');
  console.log('  npm run set-password -- --status     # 查看当前鉴权配置状态');
  process.exit(0);
}

if (arg === '--status') {
  const cfg = readConfig();
  const hasHash = Boolean(cfg.auth?.passwordHash);
  console.log(`配置文件: ${configPath}`);
  console.log(`密码保护: ${hasHash ? '已启用（scrypt 哈希）' : '未启用'}`);
  process.exit(0);
}

if (arg === '--clear') {
  writeConfig(null);
  console.log(`已清除密码保护（已更新 ${configPath}，无需重启服务立即生效）`);
  process.exit(0);
}

let password = arg;
if (!password) {
  password = (await promptHidden('请输入新的管理密码: ')).trim();
  if (!password) {
    console.error('密码不能为空');
    process.exit(1);
  }
  if (password.length < 4) {
    console.error('密码长度至少为 4 位');
    process.exit(1);
  }
  const confirm = (await promptHidden('请再次确认管理密码: ')).trim();
  if (password !== confirm) {
    console.error('两次输入的密码不一致');
    process.exit(1);
  }
} else if (password.length < 4) {
  console.error('密码长度至少为 4 位');
  process.exit(1);
}

writeConfig(password);
console.log(`密码已通过 scrypt 哈希写入 ${configPath}`);
console.log('说明：旧登录会话已自动失效，无需重启 SuperDash 即刻生效。');
