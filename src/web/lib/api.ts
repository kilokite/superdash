export type ServiceStatus = 'running' | 'warning' | 'stopped' | 'unknown';

export interface PanelInfo {
  id: string;
  name: string;
  description: string;
  category: string;
  port: string;
  version: string;
  order: number;
  path: string;
  entryFile: string;
  iconUrl: string | null;
  iconName: string | null;
  iconColor: string;
  actionsCount: number;
  actions: string[];
  schedulesCount?: number;
  status: ServiceStatus;
  statusText: string;
  updatedAt: string;
}

export type TaskStatus = 'running' | 'success' | 'failed' | 'cancelled';
export type TaskTrigger = 'manual' | 'schedule';

export interface TaskRecord {
  id: string;
  panel: string;
  action: string;
  scriptFile: string;
  method: string;
  endpoint: string;
  mode: 'async' | 'sync';
  trigger?: TaskTrigger;
  scheduleId?: string;
  lock?: string;
  label?: string;
  status: TaskStatus;
  progress: number | null;
  exitCode: number | null;
  pid: number | null;
  startedAt: string;
  endedAt: string | null;
  durationMs: number | null;
}

export type ScheduleLastStatus = TaskStatus | 'skipped' | null;

export interface ScheduleItem {
  key: string;
  id: string;
  panel: string;
  panelName: string;
  panelIconUrl: string | null;
  panelIconName: string | null;
  panelIconColor: string;
  name: string;
  description: string;
  action: string;
  scriptFile: string | null;
  scriptMissing: boolean;
  defaultCron: string;
  cron: string;
  cronLabel: string;
  cronCustomized: boolean;
  cronValid: boolean;
  cronError?: string;
  defaultEnabled: boolean;
  enabled: boolean;
  lock: string;
  timeoutSec: number;
  hasBody: boolean;
  nextRuns: string[];
  runningTaskId: string | null;
  lastRunAt: string | null;
  lastTaskId: string | null;
  lastStatus: ScheduleLastStatus;
  lastDurationMs: number | null;
  lastExitCode: number | null;
  runCount: number;
}

export interface SchedulesResponse {
  schedules: ScheduleItem[];
  timezone: string;
  serverTime: string;
}

export interface CronPreviewResponse {
  valid: boolean;
  error?: string;
  label?: string;
  nextRuns?: string[];
  timezone?: string;
}

export interface SystemInfo {
  hostname: string;
  platform: string;
  osLabel: string;
  ip: string;
  cpuPercent: number;
  cpuHistory: number[];
  memUsedGb: number;
  memTotalGb: number;
  uptimeDays: number;
  panelsDir: string;
  agentDocPath: string;
  authEnabled: boolean;
}

export type ConnectionMode = 'ssh' | 'ssh-mcp' | 'local' | 'custom';

export interface PromptConfig {
  connectionMode: ConnectionMode;
  hostAlias: string;
  sshUser: string;
  mcpServerName: string;
  customConnectText: string;
  extraInstructions: string;
  customTemplate: string;
}

export const DEFAULT_PROMPT_CONFIG: PromptConfig = {
  connectionMode: 'ssh',
  hostAlias: '',
  sshUser: '',
  mcpServerName: '',
  customConnectText: '',
  extraInstructions: '',
  customTemplate: '',
};

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string; message?: string };
      if (data?.error) message = data.error;
      else if (data?.message) message = data.message;
    } catch {
      const text = await res.text();
      if (text) message = text;
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getAuth: () =>
    reqJson<{ authEnabled: boolean; authSource: 'config' | 'env' | 'none'; authenticated: boolean }>(
      '/api/auth/me'
    ),
  login: (password: string) =>
    reqJson<{ ok: boolean }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }),
  logout: () => reqJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  setPassword: (payload: { currentPassword?: string; newPassword?: string; clear?: boolean }) =>
    reqJson<{ ok: boolean; authEnabled: boolean; authSource: 'config' | 'env' | 'none' }>(
      '/api/auth/password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  getSystem: () => reqJson<SystemInfo>('/api/system'),
  getPanels: () => reqJson<{ panels: PanelInfo[]; panelsDir: string }>('/api/panels'),
  rescanPanels: () => reqJson<{ ok: boolean; panels: PanelInfo[] }>('/api/panels/rescan', { method: 'POST' }),
  getTasks: () => reqJson<{ tasks: TaskRecord[] }>('/api/tasks'),
  cancelTask: (id: string) =>
    reqJson<{ ok: boolean; task: TaskRecord }>(`/api/tasks/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    }),
  clearCompletedTasks: () =>
    reqJson<{ ok: boolean; removed: number }>('/api/tasks/completed', { method: 'DELETE' }),
  getSchedules: (panel?: string) =>
    reqJson<SchedulesResponse>(
      panel ? `/api/schedules?panel=${encodeURIComponent(panel)}` : '/api/schedules'
    ),
  updateSchedule: (
    panel: string,
    id: string,
    patch: { enabled?: boolean; cron?: string; resetCron?: boolean }
  ) =>
    reqJson<{ ok: boolean; schedule: ScheduleItem }>(
      `/api/schedules/${encodeURIComponent(panel)}/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }
    ),
  runSchedule: (panel: string, id: string) =>
    reqJson<{ ok: boolean; taskId: string; task: TaskRecord; conflict?: boolean }>(
      `/api/schedules/${encodeURIComponent(panel)}/${encodeURIComponent(id)}/run`,
      { method: 'POST' }
    ),
  setScheduleTimezone: (timezone: string) =>
    reqJson<{ ok: boolean; timezone: string }>('/api/schedules/timezone', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timezone }),
    }),
  previewCron: (cron: string) =>
    reqJson<CronPreviewResponse>('/api/schedules/preview-cron', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cron }),
    }),
  getAgentDoc: () => reqJson<{ path: string; content: string }>('/api/agent-doc'),
  getPromptConfig: () => reqJson<{ config: PromptConfig }>('/api/prompt-config'),
  savePromptConfig: (config: PromptConfig) =>
    reqJson<{ ok: boolean; config: PromptConfig }>('/api/prompt-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    }),
};
