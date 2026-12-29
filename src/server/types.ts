export interface PanelScheduleDecl {
  id: string;
  name: string;
  description?: string;
  action: string;
  cron: string;
  enabled?: boolean;
  body?: Record<string, unknown> | string;
  query?: Record<string, string>;
  lock?: string;
  timeoutSec?: number;
}

export interface PanelMeta {
  name?: string;
  description?: string;
  category?: string;
  port?: string;
  version?: string;
  order?: number;
  statusAction?: string;
  icon?: string;
  iconColor?: string;
  schedules?: PanelScheduleDecl[];
}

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
  schedulesCount: number;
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
