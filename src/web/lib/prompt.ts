import type { PromptConfig, SystemInfo } from '@/lib/api';

export interface BuildPromptOptions {
  config: PromptConfig;
  system: SystemInfo | null;
  task?: string;
}

export function buildConnectionPhrase(config: PromptConfig, system: SystemInfo | null): string {
  const host = config.hostAlias.trim() || system?.hostname || '服务器';

  switch (config.connectionMode) {
    case 'ssh-mcp': {
      const tool = config.mcpServerName.trim();
      return tool
        ? `请通过 ${tool}（SSH MCP）连接到主机 ${host}`
        : `请使用 SSH MCP 连接到主机 ${host}`;
    }
    case 'local':
      return '请直接在本机操作';
    case 'custom': {
      const custom = config.customConnectText.trim();
      return custom || `请连接到主机 ${host}`;
    }
    case 'ssh':
    default: {
      const target = config.sshUser.trim() ? `${config.sshUser.trim()}@${host}` : host;
      return `请 SSH 登录 ${target}`;
    }
  }
}

export function buildAgentPrompt({ config, system, task }: BuildPromptOptions): string {
  const host = config.hostAlias.trim() || system?.hostname || '服务器';
  const agentDoc = system?.agentDocPath || '/opt/superdash/AGENT.md';
  const rawPanelsDir = system?.panelsDir || '/opt/superdash/panels';
  const cleanPanelsDir = rawPanelsDir.replace(/[\\/]+$/, '');
  const connect = buildConnectionPhrase(config, system);
  const cleanTask = (task || '').trim();

  if (config.customTemplate.trim()) {
    const rendered = config.customTemplate
      .replace(/\{\{\s*connect\s*\}\}/g, connect)
      .replace(/\{\{\s*host\s*\}\}/g, host)
      .replace(/\{\{\s*agentDoc\s*\}\}/g, agentDoc)
      .replace(/\{\{\s*panelsDir\s*\}\}/g, cleanPanelsDir)
      .replace(/\{\{\s*task\s*\}\}/g, cleanTask);
    return config.extraInstructions.trim()
      ? `${rendered.trim()}\n补充要求：${config.extraInstructions.trim()}`
      : rendered.trim();
  }

  const contextHead = `${connect}，先阅读 ${agentDoc}（板块目录：${cleanPanelsDir}）`;
  const base = cleanTask
    ? `${contextHead}，${cleanTask}`
    : `${contextHead}，然后按以下需求帮我处理：`;

  if (config.extraInstructions.trim()) {
    return cleanTask
      ? `${base}\n补充要求：${config.extraInstructions.trim()}`
      : `${contextHead}（补充要求：${config.extraInstructions.trim()}），然后按以下需求帮我处理：`;
  }
  return base;
}
