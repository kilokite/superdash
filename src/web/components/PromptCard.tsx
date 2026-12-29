import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DEFAULT_PROMPT_CONFIG,
  type ConnectionMode,
  type PanelInfo,
  type PromptConfig,
  type SystemInfo,
} from '@/lib/api';
import { buildAgentPrompt } from '@/lib/prompt';
import { cn } from '@/lib/utils';

interface PromptCardProps {
  system: SystemInfo | null;
  config: PromptConfig;
  onSaveConfig: (next: PromptConfig) => Promise<void>;
  activePanel?: PanelInfo | null;
  defaultTask?: string;
  defaultExpanded?: boolean;
  title?: string;
  compact?: boolean;
}

const MODE_OPTIONS: { id: ConnectionMode; label: string; hint: string }[] = [
  { id: 'ssh', label: 'SSH 命令', hint: '直接通过 SSH 登录主机' },
  { id: 'ssh-mcp', label: 'SSH MCP', hint: '使用 SSH 类 MCP 工具连接' },
  { id: 'local', label: '本机 Agent', hint: 'AI 已在目标服务器本地运行' },
  { id: 'custom', label: '自定义连接', hint: '自由编写连接方式与上下文' },
];

export function PromptCard({
  system,
  config,
  onSaveConfig,
  activePanel = null,
  defaultTask = '',
  defaultExpanded = false,
  title = '把这段提示词发给你的 AI Agent 开始协作',
  compact = false,
}: PromptCardProps) {
  const [draft, setDraft] = useState<PromptConfig>(config);
  const [taskText, setTaskText] = useState(defaultTask);
  const [customizerOpen, setCustomizerOpen] = useState(defaultExpanded);
  const [advancedOpen, setAdvancedOpen] = useState(Boolean(config.customTemplate));
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(config);
    if (config.customTemplate) setAdvancedOpen(true);
  }, [config]);

  useEffect(() => {
    setTaskText(defaultTask);
  }, [defaultTask]);

  const isDirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(config), [draft, config]);

  const promptText = useMemo(
    () => buildAgentPrompt({ config: draft, system, task: taskText }),
    [draft, system, taskText]
  );

  const quickTasks = useMemo(() => {
    const items: { label: string; value: string }[] = [
      { label: '仅连接上下文', value: '' },
      { label: '部署新服务并建板块', value: '帮我安装配置 Nginx，并在 panels/ 下添加一个管理板块。' },
      { label: '修改现有板块', value: '帮我调整现有服务板块的界面与脚本功能：' },
    ];
    if (activePanel) {
      items.splice(1, 0, {
        label: `修改当前板块 (${activePanel.name})`,
        value: `帮我修改 ${activePanel.path} 板块：`,
      });
    }
    return items;
  }, [activePanel]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      if (isDirty) {
        await handleSave();
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveConfig(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setDraft(DEFAULT_PROMPT_CONFIG);
    setAdvancedOpen(false);
    setSaving(true);
    try {
      await onSaveConfig(DEFAULT_PROMPT_CONFIG);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const agentPath = system?.agentDocPath || '/opt/superdash/AGENT.md';
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === draft.connectionMode);

  return (
    <div
      className={cn(
        'w-full rounded-2xl border border-[#EAEAEF] bg-white sd-shadow-xs transition-shadow duration-200',
        compact ? 'p-4' : 'px-5 py-[18px]'
      )}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[14px] font-medium text-[#111114]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#F97316]" />
          <span>{title}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCustomizerOpen((v) => !v)}
            className={cn(
              'sd-pressable inline-flex h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium cursor-pointer',
              customizerOpen
                ? 'border-[#DCDCE4] bg-[#F1F1F4] text-[#111114]'
                : 'border-[#EAEAEF] bg-white text-[#71717A] hover:border-[#DCDCE4] hover:text-[#111114]'
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>自定义</span>
            <ChevronDown
              className={cn(
                'h-3 w-3 transition-transform duration-200',
                customizerOpen ? 'rotate-180' : ''
              )}
            />
          </button>

          <Button
            type="button"
            size="sm"
            onClick={handleCopy}
            className="sd-pressable h-[32px] rounded-lg bg-[#18181B] px-3.5 text-xs font-medium text-white hover:bg-[#27272A]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? '已复制' : '复制提示词'}</span>
          </Button>
        </div>
      </div>

      {/* Smooth Collapsible Customizer Panel */}
      <div className="sd-accordion" data-open={customizerOpen ? 'true' : 'false'}>
        <div>
          <div className="mt-3.5 flex flex-col gap-3 rounded-xl border border-[#EFEFF3] bg-[#F7F7F9] p-3.5">
            {/* Connection Mode Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {MODE_OPTIONS.map((m) => {
                  const active = draft.connectionMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, connectionMode: m.id }))}
                      className={cn(
                        'sd-pressable rounded-[7px] px-2.5 py-1 text-xs font-medium cursor-pointer',
                        active
                          ? 'border border-[#EAEAEF] bg-white text-[#111114] sd-shadow-xs'
                          : 'border border-transparent text-[#71717A] hover:text-[#111114]'
                      )}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-[#9A9AA6]">{activeModeMeta?.hint}</span>
            </div>

            {/* Dynamic Connection Fields */}
            {draft.connectionMode !== 'local' && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {draft.connectionMode !== 'custom' && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#71717A]">
                      主机别名 / 地址
                    </label>
                    <Input
                      value={draft.hostAlias}
                      onChange={(e) => setDraft((prev) => ({ ...prev, hostAlias: e.target.value }))}
                      placeholder={system?.hostname || '例如 prod-hk-01'}
                      className="h-8 rounded-lg border-[#EAEAEF] bg-white font-mono text-xs shadow-none"
                    />
                  </div>
                )}

                {draft.connectionMode === 'ssh' && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#71717A]">
                      SSH 用户名（可选）
                    </label>
                    <Input
                      value={draft.sshUser}
                      onChange={(e) => setDraft((prev) => ({ ...prev, sshUser: e.target.value }))}
                      placeholder="如 root / ubuntu"
                      className="h-8 rounded-lg border-[#EAEAEF] bg-white font-mono text-xs shadow-none"
                    />
                  </div>
                )}

                {draft.connectionMode === 'ssh-mcp' && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-medium text-[#71717A]">
                      SSH MCP 名称（可选）
                    </label>
                    <Input
                      value={draft.mcpServerName}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, mcpServerName: e.target.value }))
                      }
                      placeholder="如 ssh-mcp / termius"
                      className="h-8 rounded-lg border-[#EAEAEF] bg-white font-mono text-xs shadow-none"
                    />
                  </div>
                )}

                {draft.connectionMode === 'custom' && (
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label className="text-[11px] font-medium text-[#71717A]">
                      自定义连接引导语
                    </label>
                    <Input
                      value={draft.customConnectText}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, customConnectText: e.target.value }))
                      }
                      placeholder="例如：请用我的 Tailscale SSH MCP 连接 hk-node"
                      className="h-8 rounded-lg border-[#EAEAEF] bg-white text-xs shadow-none"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Open-ended Task Input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-[#71717A]">
                本次需求（可选，留空生成通用连接上下文）
              </label>
              <Input
                value={taskText}
                onChange={(e) => setTaskText(e.target.value)}
                placeholder="新增板块、修改已有板块、排查服务问题，或留空粘贴后再自由补充..."
                className="h-8 rounded-lg border-[#EAEAEF] bg-white text-xs shadow-none"
              />
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {quickTasks.map((qt) => (
                  <button
                    key={qt.label}
                    type="button"
                    onClick={() => setTaskText(qt.value)}
                    className={cn(
                      'sd-pressable rounded-md border px-2 py-0.5 text-[11px] cursor-pointer',
                      taskText === qt.value
                        ? 'border-[#18181B] bg-[#18181B] text-white'
                        : 'border-[#EAEAEF] bg-white text-[#71717A] hover:text-[#111114]'
                    )}
                  >
                    {qt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Persistent Extra Instructions */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium text-[#71717A]">
                长期附加说明（可选，会持久化保存）
              </label>
              <Input
                value={draft.extraInstructions}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, extraInstructions: e.target.value }))
                }
                placeholder="例如：不要直接改生产配置先备份、优先用 Docker Compose..."
                className="h-8 rounded-lg border-[#EAEAEF] bg-white text-xs shadow-none"
              />
            </div>

            {/* Optional Full Template Override */}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="inline-flex w-fit items-center gap-1 text-[11px] font-medium text-[#71717A] hover:text-[#111114] cursor-pointer"
              >
                <ChevronDown
                  className={cn(
                    'h-3 w-3 transition-transform duration-200',
                    advancedOpen ? 'rotate-180' : ''
                  )}
                />
                <span>高级：自定义完整提示词模板</span>
              </button>

              <div className="sd-accordion" data-open={advancedOpen ? 'true' : 'false'}>
                <div>
                  <textarea
                    value={draft.customTemplate}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, customTemplate: e.target.value }))
                    }
                    rows={3}
                    placeholder="留空则使用默认拼接；支持变量 {{connect}} {{host}} {{agentDoc}} {{panelsDir}} {{task}}"
                    className="w-full rounded-lg border border-[#EAEAEF] bg-white px-3 py-2 font-mono text-xs leading-relaxed text-[#111114] outline-none focus:border-[#18181B]"
                  />
                </div>
              </div>
            </div>

            {/* Customizer Footer */}
            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-[11px] text-[#71717A] hover:text-[#111114] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>恢复默认</span>
              </button>

              <div className="flex items-center gap-2">
                {savedNotice && (
                  <span className="text-[11px] font-medium text-[#15803D]">已保存到 config.json</span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!isDirty || saving}
                  onClick={handleSave}
                  className="sd-pressable h-7 rounded-lg border-[#EAEAEF] bg-white px-3 text-xs text-[#111114]"
                >
                  {saving ? '保存中...' : '保存连接配置'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Dark Code Prompt Box */}
      <div className="mt-3.5 rounded-xl bg-[#111114] px-[18px] py-4 text-[13px] leading-[22px] text-[#E4E4E7] select-all whitespace-pre-wrap break-words">
        {promptText}
      </div>

      {/* Footer Row */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[#71717A]">
          规范文档 <span className="font-mono text-[11px]">{agentPath}</span> 已就绪，无需额外 CLI
        </span>
        <span className="font-mono text-[11px] text-[#9A9AA6]">HTML · .sh · .mjs · .py</span>
      </div>
    </div>
  );
}
