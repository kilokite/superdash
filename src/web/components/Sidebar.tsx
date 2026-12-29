import { useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronsLeft,
  Clock,
  FileCode2,
  Gauge,
  Home,
  Inbox,
  Lock,
  LockOpen,
  Upload,
} from 'lucide-react';
import { BrandLockup } from '@/components/BrandMark';
import { PanelIcon } from '@/components/PanelIcon';
import type { PanelInfo, ScheduleItem, SystemInfo, TaskRecord } from '@/lib/api';
import { cn } from '@/lib/utils';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  system: SystemInfo | null;
  panels: PanelInfo[];
  tasks: TaskRecord[];
  schedules: ScheduleItem[];
  activeView: 'overview' | 'schedules' | string;
  onSelectView: (view: 'overview' | 'schedules' | string) => void;
  runningTasks: TaskRecord[];
  onOpenTasks: (taskId?: string, initialTab?: 'all' | 'running' | 'completed') => void;
  onOpenAgentDoc: () => void;
  onOpenPassword: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  system,
  panels,
  tasks,
  schedules,
  activeView,
  onSelectView,
  runningTasks,
  onOpenTasks,
  onOpenAgentDoc,
  onOpenPassword,
}: SidebarProps) {
  const [activityOpen, setActivityOpen] = useState(true);
  const [servicesOpen, setServicesOpen] = useState(true);

  const runningTaskByPanel = new Map<string, TaskRecord>();
  for (const t of runningTasks) {
    if (!runningTaskByPanel.has(t.panel)) runningTaskByPanel.set(t.panel, t);
  }

  const onlinePanelCount = panels.filter((p) => p.status === 'running' || p.status === 'warning').length;
  const enabledSchedulesCount = schedules.filter((s) => s.enabled).length;

  return (
    <aside
      aria-hidden={collapsed}
      className={cn(
        'relative flex h-screen shrink-0 flex-col overflow-hidden border-r border-[#EFEFF3] bg-[#F7F7F9] select-none transition-[width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
        collapsed ? 'w-0 border-r-0 opacity-0 pointer-events-none' : 'w-[256px] opacity-100'
      )}
    >
      <div className="flex h-full w-[256px] flex-col justify-between px-4 pb-[14px] pt-[18px]">
        {/* Brand Header pinned above scroll area so SVG logo sparks never clip */}
        <div className="mb-4 flex shrink-0 items-center justify-between">
          <button
            type="button"
            aria-label="SuperDash 服务总览"
            onClick={() => onSelectView('overview')}
            className="sd-pressable flex items-center cursor-pointer"
          >
            <BrandLockup markSize={24} playOnHover fast />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title="收起侧边栏"
            className="sd-pressable flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAEAEF] bg-white text-[#52525B] sd-shadow-xs hover:border-[#DCDCE4] hover:text-[#111114] cursor-pointer"
          >
            <ChevronsLeft className="h-[14px] w-[14px]" />
          </button>
        </div>

        {/* Top scrollable stack */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">

          {/* Primary Navigation */}
          <nav className="flex flex-col gap-[3px]">
            <button
              type="button"
              onClick={() => onSelectView('overview')}
              className={cn(
                'sd-pressable flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] cursor-pointer',
                activeView === 'overview'
                  ? 'bg-[#EBEBEF] font-medium text-[#111114]'
                  : 'text-[#111114]/85 hover:bg-[#EBEBEF]/60 hover:text-[#111114]'
              )}
            >
              <Home className="h-4 w-4 shrink-0 text-[#52525B]" strokeWidth={1.8} />
              <span>服务总览</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('schedules')}
              className={cn(
                'sd-pressable flex h-9 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] cursor-pointer',
                activeView === 'schedules'
                  ? 'bg-[#EBEBEF] font-medium text-[#111114]'
                  : 'text-[#111114]/85 hover:bg-[#EBEBEF]/60 hover:text-[#111114]'
              )}
            >
              <span className="flex items-center gap-2.5">
                <CalendarClock className="h-4 w-4 shrink-0 text-[#52525B]" strokeWidth={1.8} />
                <span>定时任务</span>
              </span>
              {schedules.length > 0 && (
                <span
                  className={cn(
                    'inline-flex h-[18px] items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-medium',
                    enabledSchedulesCount > 0
                      ? 'bg-[#EAFBF0] text-[#15803D]'
                      : 'bg-[#EBEBEF] text-[#71717A]'
                  )}
                >
                  {enabledSchedulesCount}/{schedules.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenTasks(undefined, 'all')}
              className="sd-pressable flex h-9 w-full items-center justify-between rounded-[10px] px-2.5 text-[13px] text-[#111114]/85 hover:bg-[#EBEBEF]/60 hover:text-[#111114] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Gauge className="h-4 w-4 shrink-0 text-[#52525B]" strokeWidth={1.8} />
                <span>后台任务</span>
              </span>
              {runningTasks.length > 0 && (
                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FFF3E8] px-1.5 font-mono text-[11px] font-medium text-[#C2410C]">
                  {runningTasks.length}
                </span>
              )}
            </button>
          </nav>

          {/* Group 1: Activity & Tasks Tree (监控与任务 ⌄) */}
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setActivityOpen((v) => !v)}
              className="flex w-fit items-center gap-1.5 px-1.5 text-xs font-medium text-[#71717A] transition-colors hover:text-[#111114] cursor-pointer"
            >
              <span>监控与任务</span>
              <ChevronDown
                className={cn(
                  'h-3 w-3 transition-transform duration-200',
                  activityOpen ? '' : '-rotate-90'
                )}
              />
            </button>

            <div className="sd-accordion" data-open={activityOpen ? 'true' : 'false'}>
              <div className="flex flex-col gap-1">
                {/* All Activity parent row */}
                <button
                  type="button"
                  onClick={() => onSelectView('overview')}
                  className="sd-pressable flex items-center gap-[9px] rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#111114] hover:bg-[#EBEBEF]/60 cursor-pointer"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="shrink-0"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="12" r="7" stroke="#52525B" strokeWidth="1.7" />
                    <circle cx="13.5" cy="11.5" r="5" stroke="#9A9AA6" strokeWidth="1.3" />
                  </svg>
                  <span>全部活动</span>
                </button>

                {/* Tree Branch Wrap with exact curved L-connectors aligned to parent icon */}
                <div className="flex items-start gap-0.5 pl-[5px]">
                  <svg
                    width="22"
                    height="100"
                    viewBox="0 0 22 100"
                    fill="none"
                    className="shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      d="M11 0V10C11 13.3 13.7 16 17 16H21"
                      stroke="#D8D8E0"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M11 10V44C11 47.3 13.7 50 17 50H21"
                      stroke="#D8D8E0"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M11 44V78C11 81.3 13.7 84 17 84H21"
                      stroke="#D8D8E0"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                  </svg>

                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectView('overview')}
                      className="sd-pressable flex h-8 w-full items-center justify-between rounded-lg pl-1.5 pr-2.5 text-[13px] text-[#111114] hover:bg-[#EBEBEF]/60 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Inbox className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.7} />
                        <span>运行中</span>
                      </span>
                      <span className="font-mono text-xs text-[#9A9AA6]">{onlinePanelCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenTasks(runningTasks[0]?.id, 'running')}
                      className="sd-pressable flex h-8 w-full items-center justify-between rounded-lg pl-1.5 pr-2.5 text-[13px] text-[#111114] hover:bg-[#EBEBEF]/60 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Upload className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.7} />
                        <span>后台任务</span>
                      </span>
                      <span
                        className={cn(
                          'font-mono text-xs',
                          runningTasks.length > 0 ? 'font-medium text-[#F97316]' : 'text-[#9A9AA6]'
                        )}
                      >
                        {runningTasks.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenTasks(undefined, 'all')}
                      className="sd-pressable flex h-8 w-full items-center justify-between rounded-lg pl-1.5 pr-2.5 text-[13px] text-[#111114] hover:bg-[#EBEBEF]/60 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Clock className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.7} />
                        <span>执行记录</span>
                      </span>
                      <span className="font-mono text-xs text-[#9A9AA6]">{tasks.length}</span>
                    </button>
                  </div>
                </div>

                {/* AGENT.md spec link */}
                <button
                  type="button"
                  onClick={onOpenAgentDoc}
                  className="sd-pressable mt-0.5 flex items-center gap-[9px] rounded-lg px-2 py-1.5 text-[13px] text-[#111114] hover:bg-[#EBEBEF]/60 cursor-pointer"
                >
                  <FileCode2 className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.7} />
                  <span>AGENT.md 规范</span>
                </button>
              </div>
            </div>
          </div>

          {/* Group 2: Service Panels (服务板块 ⌄) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-1.5">
              <button
                type="button"
                onClick={() => setServicesOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-medium text-[#71717A] transition-colors hover:text-[#111114] cursor-pointer"
              >
                <span>服务板块</span>
                <ChevronDown
                  className={cn(
                    'h-3 w-3 transition-transform duration-200',
                    servicesOpen ? '' : '-rotate-90'
                  )}
                />
              </button>
              <span className={cn('text-[11px] text-[#9A9AA6]', panels.length === 0 ? 'font-mono' : '')}>
                {panels.length === 0 ? 'panels/' : `${panels.length} 个`}
              </span>
            </div>

            <div className="sd-accordion" data-open={servicesOpen ? 'true' : 'false'}>
              <div>
                {panels.length === 0 ? (
                  <div className="flex flex-col gap-1 rounded-xl border border-dashed border-[#DFDFE6] bg-white px-3 py-3">
                    <span className="text-xs font-medium text-[#111114]">目录为空</span>
                    <span className="text-[11px] leading-[17px] text-[#71717A]">
                      AI 写入 panels/ 后自动出现在此
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {panels.map((p) => {
                      const running = runningTaskByPanel.get(p.id);
                      const isActive = activeView === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectView(p.id)}
                          className={cn(
                            'sd-pressable group flex h-9 w-full items-center justify-between gap-2 rounded-[10px] px-2 text-[13px] cursor-pointer',
                            isActive
                              ? 'bg-[#EBEBEF] font-semibold text-[#111114]'
                              : 'font-medium text-[#111114]/90 hover:bg-[#EBEBEF]/60 hover:text-[#111114]'
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <PanelIcon
                              panelId={p.id}
                              iconUrl={p.iconUrl}
                              iconName={p.iconName}
                              iconColor={p.iconColor}
                              size="sm"
                              className="group-hover:scale-[1.04]"
                            />
                            <span className="truncate">{p.name}</span>
                          </span>
                          {running ? (
                            <span
                              title={running.progress !== null ? `任务运行中 ${running.progress}%` : '任务运行中'}
                              className="sd-live-dot mr-1 h-[6px] w-[6px] shrink-0 rounded-full bg-[#EF4444] text-[#EF4444]"
                            />
                          ) : p.status === 'stopped' ? (
                            <span className="mr-1 h-[6px] w-[6px] shrink-0 rounded-full bg-[#D4D4DC]" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Compact Host Footer (matches Figma 22:119) */}
        <div className="mt-3 flex items-center justify-between border-t border-[#EAEAEF] pl-1 pr-0.5 pt-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-[#16A34A]" />
              <span className="truncate font-mono text-xs font-medium text-[#111114]">
                {system?.hostname || 'localhost'}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#71717A]">
              CPU {system?.cpuPercent ?? 0}% · RAM {system?.memUsedGb ?? 0}G
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenPassword}
            title={system?.authEnabled ? '管理访问密码 / 退出登录' : '设置访问密码'}
            className="sd-pressable flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#EAEAEF] bg-white text-[#71717A] hover:border-[#DCDCE4] hover:text-[#111114] cursor-pointer"
          >
            {system?.authEnabled ? (
              <Lock className="h-[13px] w-[13px] text-[#111114]" />
            ) : (
              <LockOpen className="h-[13px] w-[13px]" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
