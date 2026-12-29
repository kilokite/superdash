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
  status: ServiceStatus;
  statusText: string;
  updatedAt: string;
}

export type TaskStatus = 'running' | 'success' | 'failed' | 'cancelled';

export interface TaskRecord {
  id: string;
  panel: string;
  action: string;
  scriptFile: string;
  method: string;
  endpoint: string;
  mode: 'async' | 'sync';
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
