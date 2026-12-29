import fs from 'node:fs';
import os from 'node:os';
import type { SystemInfo } from './types.js';

let prevCpu = sampleCpu();
let cachedCpuPercent = 0;
const CPU_HISTORY_LEN = 24;
const cpuHistory: number[] = Array.from({ length: CPU_HISTORY_LEN }, () => 8);

function sampleCpu() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const c of cpus) {
    idle += c.times.idle;
    total += c.times.user + c.times.nice + c.times.sys + c.times.irq + c.times.idle;
  }
  return { idle, total };
}

setInterval(() => {
  const cur = sampleCpu();
  const idleDiff = cur.idle - prevCpu.idle;
  const totalDiff = cur.total - prevCpu.total;
  prevCpu = cur;
  if (totalDiff > 0) {
    cachedCpuPercent = Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100)));
    cpuHistory.push(cachedCpuPercent);
    if (cpuHistory.length > CPU_HISTORY_LEN) {
      cpuHistory.shift();
    }
  }
}, 2000).unref();

function detectLocalIp(): string {
  const nets = os.networkInterfaces();
  for (const addrs of Object.values(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        return addr.address;
      }
    }
  }
  return '127.0.0.1';
}

function detectOsLabel(): string {
  if (process.platform === 'linux') {
    try {
      const content = fs.readFileSync('/etc/os-release', 'utf8');
      const match = content.match(/^PRETTY_NAME="?(.*?)"?$/m);
      if (match?.[1]) return match[1].replace(/\s+LTS$/i, '');
    } catch {
      // ignore
    }
    return `Linux ${os.release().split('-')[0]}`;
  }
  if (process.platform === 'darwin') {
    return `macOS ${os.release()}`;
  }
  if (process.platform === 'win32') {
    return `Windows ${os.release().split('.').slice(0, 2).join('.')}`;
  }
  return `${os.platform()} ${os.release()}`;
}

const cachedOsLabel = detectOsLabel();

export function getSystemInfo(
  panelsDir: string,
  agentDocPath: string,
  authEnabled: boolean
): SystemInfo {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  return {
    hostname: os.hostname(),
    platform: process.platform,
    osLabel: cachedOsLabel,
    ip: detectLocalIp(),
    cpuPercent: cachedCpuPercent,
    cpuHistory: [...cpuHistory],
    memUsedGb: Number((usedMem / 1024 ** 3).toFixed(1)),
    memTotalGb: Number((totalMem / 1024 ** 3).toFixed(1)),
    uptimeDays: Math.max(0, Math.floor(os.uptime() / 86400)),
    panelsDir,
    agentDocPath,
    authEnabled,
  };
}
