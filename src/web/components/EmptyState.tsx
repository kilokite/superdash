import { Folder, FolderPlus, Inbox, Terminal, Zap } from 'lucide-react';
import { PromptCard } from '@/components/PromptCard';
import type { PromptConfig, SystemInfo } from '@/lib/api';

interface EmptyStateProps {
  system: SystemInfo | null;
  promptConfig: PromptConfig;
  onSavePromptConfig: (next: PromptConfig) => Promise<void>;
}

const STEPS = [
  {
    code: 'STEP 01',
    badge: 'SSH / MCP',
    badgeClass: 'border border-[#EAEAEF] bg-white text-[#71717A]',
    Icon: Terminal,
    title: 'AI 连接服务器部署服务',
    desc: '通过 SSH、SSH MCP 或本机 Agent 安装并配置 Nginx、Docker 或任意服务',
  },
  {
    code: 'STEP 02',
    badge: 'panels/',
    badgeClass: 'bg-[#FFF3E8] text-[#C2410C]',
    Icon: Folder,
    title: '写入 panels/<名称>/',
    desc: '自由设计 index.html 页面与专属 icon.svg，并在 actions/ 放入独立脚本',
  },
  {
    code: 'STEP 03',
    badge: '热加载',
    badgeClass: 'bg-[#EAFBF0] text-[#15803D]',
    Icon: Zap,
    title: '自动扫描即刻生效',
    desc: '无需编译前端或重启主服务，文件落盘即注册为侧边栏服务板块',
  },
];

export function EmptyState({ system, promptConfig, onSavePromptConfig }: EmptyStateProps) {
  return (
    <div className="flex flex-1 overflow-y-auto bg-white px-6 py-8 sm:px-12">
      <div className="sd-view-enter mx-auto my-auto flex w-full max-w-[860px] flex-col items-center gap-[26px]">
        {/* Hero Header */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-[52px] w-[52px] items-center justify-center rounded-xl border border-[#EAEAEF] bg-white sd-shadow-xs">
            <FolderPlus className="h-6 w-6 text-[#F97316]" strokeWidth={1.75} />
          </div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#111114]">
            面板当前为空，等待 AI 部署第一个服务
          </h1>
          <p className="max-w-[580px] text-[13px] leading-[21px] text-[#71717A]">
            SuperDash 不预设固定管理功能。当你的 AI Agent 部署服务，并将自定义 HTML、图标与执行脚本写入{' '}
            <code className="rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[12px] text-[#111114]">
              panels/
            </code>{' '}
            目录后，管理板块会自动出现在左侧。
          </p>
        </div>

        {/* Fintrack Light-Gray Onboarding Tray containing 3 White Step Cards */}
        <div className="sd-stagger-1 flex w-full flex-col gap-3 rounded-2xl border border-[#EFEFF3] bg-[#F5F5F7] p-3.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <Inbox className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.75} />
              <span className="text-[13px] font-medium text-[#111114]">快速接入流程</span>
              <span className="rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#71717A]">
                3 步
              </span>
            </div>
            <span className="text-[11px] text-[#71717A]">目录即面板 · 零编译热加载</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STEPS.map((step) => {
              const StepIcon = step.Icon;
              return (
                <div
                  key={step.code}
                  className="sd-card-interactive flex flex-col gap-2.5 rounded-xl border border-[#EAEAEF] bg-white px-4 pb-4 pt-3.5 sd-shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-[0.04em] text-[#71717A]">
                      <StepIcon className="h-[13px] w-[13px]" />
                      <span>{step.code}</span>
                    </span>
                    <span
                      className={`rounded-[6px] px-2 py-[3px] text-[11px] font-medium ${step.badgeClass}`}
                    >
                      {step.badge}
                    </span>
                  </div>
                  <div className="text-[14px] font-bold text-[#111114]">{step.title}</div>
                  <p className="text-xs leading-[19px] text-[#71717A]">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Customizable AI Prompt Card */}
        <div className="sd-stagger-2 w-full">
          <PromptCard
            system={system}
            config={promptConfig}
            onSaveConfig={onSavePromptConfig}
          />
        </div>
      </div>
    </div>
  );
}
