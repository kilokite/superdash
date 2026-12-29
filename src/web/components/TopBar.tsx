import {
  CalendarClock,
  ChevronRight,
  Compass,
  ExternalLink,
  FileCode2,
  PanelLeftOpen,
  RefreshCw,
  Server,
  Sparkles,
} from 'lucide-react';
import type { PanelInfo, SystemInfo, TaskRecord } from '@/lib/api';
import { cn } from '@/lib/utils';

interface TopBarProps {
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  system: SystemInfo | null;
  panelsCount: number;
  activePanel: PanelInfo | null;
  isSchedulesView?: boolean;
  schedulesEnabledCount?: number;
  schedulesTotalCount?: number;
  scheduleTimezone?: string;
  runningTasks: TaskRecord[];
  onOpenTasks: (taskId?: string) => void;
  onOpenAgentDoc: () => void;
  onOpenAddPanel: () => void;
  onRescan: () => void;
  onReloadPanel: () => void;
  scanning: boolean;
}

export function TopBar({
  sidebarCollapsed,
  onExpandSidebar,
  system,
  panelsCount,
  activePanel,
  isSchedulesView = false,
  schedulesEnabledCount = 0,
  schedulesTotalCount = 0,
  scheduleTimezone = 'Asia/Shanghai',
  runningTasks,
  onOpenTasks,
  onOpenAgentDoc,
  onOpenAddPanel,
  onRescan,
  onReloadPanel,
  scanning,
}: TopBarProps) {
  const isEmptyOverview = !activePanel && panelsCount === 0;
  const firstRunning = runningTasks[0];

  const rootLabel = activePanel ? '服务板块' : 'SuperDash';
  const leafLabel = isSchedulesView
    ? '定时任务'
    : activePanel
      ? activePanel.name
      : isEmptyOverview
        ? '首次启动引导'
        : '服务总览';

  return (
    <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#EFEFF3] bg-white px-6 sm:px-9">
      {/* Left Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2.5">
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={onExpandSidebar}
            title="展开侧边栏"
            className="sd-pressable mr-1 flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAEAEF] bg-white text-[#52525B] sd-shadow-xs hover:border-[#DCDCE4] hover:text-[#111114] cursor-pointer"
          >
            <PanelLeftOpen className="h-3.5 w-3.5" />
          </button>
        )}

        <nav className="flex min-w-0 items-center gap-2 text-[13px]">
          <span className="inline-flex items-center gap-1.5 text-[#71717A]">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0">
              <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
              <path d="M3 10h18" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <span className="hidden sm:inline font-medium">{rootLabel}</span>
          </span>

          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />

          <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#111114]">
            {isSchedulesView ? (
              <CalendarClock className="h-[14px] w-[14px] shrink-0 text-[#52525B]" strokeWidth={1.8} />
            ) : activePanel ? (
              <Server className="h-[14px] w-[14px] shrink-0 text-[#52525B]" strokeWidth={1.8} />
            ) : (
              <Compass className="h-[14px] w-[14px] shrink-0 text-[#52525B]" strokeWidth={1.8} />
            )}
            <span className="truncate">{leafLabel}</span>
          </span>
        </nav>

        {/* Quiet borderless path chip (matches refined Figma 25:214 & 22:142) */}
        <div className="hidden md:inline-flex items-center gap-1.5 rounded-[6px] bg-[#F7F7F9] px-2 py-[3px] text-[11px] text-[#71717A]">
          {!activePanel && (
            <span
              className={cn(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                isSchedulesView && schedulesEnabledCount === 0 ? 'bg-[#A1A1AA]' : 'bg-[#16A34A]'
              )}
            />
          )}
          <span className="max-w-[280px] truncate font-mono">
            {isSchedulesView
              ? scheduleTimezone
              : activePanel
                ? activePanel.entryFile
                : system?.panelsDir || '/opt/superdash/panels'}
          </span>
        </div>
      </div>

      {/* Right Controls — unified 28px understated Linear/Fintrack rhythm */}
      <div className="flex shrink-0 items-center gap-2.5">
        {isEmptyOverview ? (
          <button
            type="button"
            onClick={onOpenAgentDoc}
            className="sd-pressable inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-xs font-medium text-[#71717A] hover:bg-[#F5F5F7] hover:text-[#111114] cursor-pointer"
          >
            <FileCode2 className="h-3.5 w-3.5 text-[#52525B]" />
            <span className="font-mono">AGENT.md</span>
          </button>
        ) : (
          <>
            {runningTasks.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenTasks(firstRunning?.id)}
                className="sd-pressable inline-flex h-7 items-center gap-[7px] rounded-full border border-[#EAEAEF] bg-white px-2.5 text-xs font-medium text-[#111114] sd-shadow-xs hover:border-[#DCDCE4] cursor-pointer"
              >
                <span className="sd-live-dot h-[6px] w-[6px] rounded-full bg-[#F97316] text-[#F97316]" />
                <span>后台任务</span>
                <span className="font-mono text-[11px] font-medium text-[#F97316]">
                  {firstRunning?.progress !== null && firstRunning?.progress !== undefined
                    ? `${firstRunning.progress}%`
                    : `${runningTasks.length}`}
                </span>
              </button>
            )}

            {runningTasks.length > 0 && <span className="h-3.5 w-px bg-[#EAEAEF]" />}

            {activePanel ? (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={onOpenAddPanel}
                  title="AI 提示词"
                  className="sd-pressable flex h-7 w-7 items-center justify-center rounded-[7px] text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#111114] cursor-pointer"
                >
                  <Sparkles className="h-[14px] w-[14px]" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={onReloadPanel}
                  title="刷新当前板块"
                  className="sd-pressable flex h-7 w-7 items-center justify-center rounded-[7px] text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#111114] cursor-pointer"
                >
                  <RefreshCw className="h-[15px] w-[15px]" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    window.open(`/p/${encodeURIComponent(activePanel.id)}/`, '_blank', 'noopener')
                  }
                  title="在新窗口打开"
                  className="sd-pressable flex h-7 w-7 items-center justify-center rounded-[7px] text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#111114] cursor-pointer"
                >
                  <ExternalLink className="h-[15px] w-[15px]" strokeWidth={1.8} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRescan}
                  disabled={scanning}
                  title="重新扫描 panels/ 目录"
                  className="sd-pressable flex h-7 w-7 items-center justify-center rounded-[7px] text-[#52525B] hover:bg-[#F5F5F7] hover:text-[#111114] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={cn('h-[15px] w-[15px]', scanning ? 'animate-spin' : '')}
                    strokeWidth={1.8}
                  />
                </button>
                <button
                  type="button"
                  onClick={onOpenAddPanel}
                  className="sd-pressable inline-flex h-7 items-center gap-1.5 rounded-[7px] bg-[#18181B] pl-2.5 pr-3 text-xs font-medium text-white hover:bg-[#27272A] cursor-pointer"
                >
                  <Sparkles className="h-[13px] w-[13px]" strokeWidth={2} />
                  <span>AI 提示词</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </header>
  );
}
