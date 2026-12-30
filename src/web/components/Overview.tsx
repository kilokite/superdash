import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Box,
  Check,
  Clock,
  FileText,
  Flame,
  Inbox,
  LayoutGrid,
  Search,
  Terminal,
} from 'lucide-react';
import { DotMatrixChart } from '@/components/DotMatrixChart';
import { PanelIcon } from '@/components/PanelIcon';
import { formatDuration, formatRelativeTime } from '@/lib/format';
import type { PanelInfo, SystemInfo, TaskRecord } from '@/lib/api';
import { cn } from '@/lib/utils';

interface OverviewProps {
  system: SystemInfo | null;
  panels: PanelInfo[];
  tasks: TaskRecord[];
  onSelectPanel: (id: string) => void;
  onOpenTasks: (taskId?: string, initialTab?: 'all' | 'running' | 'completed') => void;
}

export function Overview({
  system,
  panels,
  tasks,
  onSelectPanel,
  onOpenTasks,
}: OverviewProps) {
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'board'>('grid');

  const runningTasks = useMemo(() => tasks.filter((t) => t.status === 'running'), [tasks]);
  const completedTasks = useMemo(() => tasks.filter((t) => t.status !== 'running'), [tasks]);
  const runningByPanel = useMemo(() => {
    const map = new Map<string, TaskRecord>();
    for (const t of runningTasks) {
      if (!map.has(t.panel)) map.set(t.panel, t);
    }
    return map;
  }, [runningTasks]);

  const filteredPanels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return panels;
    return panels.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.port.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [panels, query]);

  const onlinePanels = useMemo(
    () => filteredPanels.filter((p) => p.status === 'running' && !runningByPanel.has(p.id)),
    [filteredPanels, runningByPanel]
  );

  const activeOrOtherPanels = useMemo(
    () => filteredPanels.filter((p) => p.status !== 'running' || runningByPanel.has(p.id)),
    [filteredPanels, runningByPanel]
  );

  const onlineCount = panels.filter((p) => p.status === 'running' || p.status === 'warning').length;
  const healthPct = panels.length > 0 ? Math.round((onlineCount / panels.length) * 100) : 100;
  const firstRunning = runningTasks[0] || null;

  // Map real 24-point CPU history into 1..4 dot heights for Fintrack sparkline
  const cpuDots = useMemo(() => {
    const history = system?.cpuHistory?.length ? system.cpuHistory : [];
    const padded = Array.from({ length: 24 }, (_, i) => {
      const val = history[history.length - 24 + i] ?? system?.cpuPercent ?? 12;
      if (val >= 70) return 4;
      if (val >= 40) return 3;
      if (val >= 15) return 2;
      return 1;
    });
    return padded;
  }, [system?.cpuHistory, system?.cpuPercent]);

  const serviceDots = useMemo(() => {
    const base = [2, 2, 3, 3, 2, 3, 3, 4, 3, 3, 4, 4, 3, 4, 4, 4, 3, 4, 3, 3, 4, 4, 3, 3];
    if (onlineCount < panels.length) {
      return base.map((v, i) => (i > 18 ? Math.max(1, v - 2) : v));
    }
    return base;
  }, [onlineCount, panels.length]);

  const taskProgressCols = useMemo(() => {
    if (!firstRunning) return Array.from({ length: 24 }, () => 2);
    const pct = Math.max(8, Math.min(100, firstRunning.progress ?? 40));
    const activeCols = Math.round((pct / 100) * 24);
    return Array.from({ length: 24 }, (_, i) => (i < activeCols ? 3 : 2));
  }, [firstRunning]);

  const taskAccentEnd = useMemo(() => {
    if (!firstRunning) return -1;
    const pct = Math.max(8, Math.min(100, firstRunning.progress ?? 40));
    return Math.max(0, Math.round((pct / 100) * 24) - 1);
  }, [firstRunning]);

  const monthLabel = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}年${now.getMonth() + 1}月`;
  }, []);

  return (
    <div className="flex-1 overflow-y-auto bg-white px-6 py-6 sm:px-9">
      <div className="sd-view-enter mx-auto flex max-w-[1200px] flex-col gap-5">
        {/* 1. Page Header + Search */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-[22px] font-bold tracking-tight text-[#111114]">服务总览</h1>
            <p className="text-[13px] text-[#71717A]">
              {monthLabel} · {system?.hostname || 'localhost'} ({system?.osLabel || 'Linux'}) ·
              由 AI Agent 部署并托管的全部服务与后台任务
            </p>
          </div>

          <div className="relative w-full sm:w-[248px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9A9AA6]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="筛选服务、端口或脚本..."
              className="h-9 w-full rounded-lg border border-[#EAEAEF] bg-white pl-8.5 pr-3 text-xs text-[#111114] placeholder:text-[#9A9AA6] sd-shadow-xs outline-none transition-colors focus:border-[#18181B]"
            />
          </div>
        </div>

        {/* 2. Three Fintrack Hero KPI Cards with Dot-Matrix Charts */}
        <div className="sd-stagger-1 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Card 1: Host Load */}
          <div className="sd-card-interactive flex h-[192px] flex-col justify-between rounded-[18px] border border-[#EAEAEF] bg-white px-5 py-[18px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-[#F97316]">
                  <span className="h-[5px] w-[5px] rounded-full bg-white" />
                </span>
                <span className="text-[13px] font-medium text-[#71717A]">主机负载概览</span>
              </div>
              <span className="inline-flex items-center gap-0.5 rounded-[6px] bg-[#EAFBF0] px-2 py-[3px] font-mono text-[11px] font-medium text-[#15803D]">
                <ArrowDown className="h-2.5 w-2.5" strokeWidth={2.5} />
                <span>{(system?.cpuPercent ?? 0) < 60 ? '低负载' : '活跃'}</span>
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              <span className="font-sans text-[34px] font-semibold leading-none tracking-[-0.03em] text-[#111114] tabular-nums">
                {system?.cpuPercent ?? 0}%
              </span>
              <span className="text-xs text-[#71717A]">
                RAM {system?.memUsedGb ?? 0}G / {system?.memTotalGb ?? 0}G · 已运行{' '}
                {system?.uptimeDays ?? 0} 天
              </span>
            </div>

            <DotMatrixChart
              heights={cpuDots}
              accentRange={[18, 23]}
              accentColor="orange"
            />
          </div>

          {/* Card 2: Online Services */}
          <div className="sd-card-interactive flex h-[192px] flex-col justify-between rounded-[18px] border border-[#EAEAEF] bg-white px-5 py-[18px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-[#16A34A] text-white">
                  <Check className="h-3 w-3" strokeWidth={2.8} />
                </span>
                <span className="text-[13px] font-medium text-[#71717A]">在线服务板块</span>
              </div>
              <span className="rounded-[6px] bg-[#EAFBF0] px-2 py-[3px] text-[11px] font-medium text-[#15803D]">
                {healthPct}% 健康
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              <span className="font-sans text-[34px] font-semibold leading-none tracking-[-0.03em] text-[#111114] tabular-nums">
                {onlineCount} / {panels.length}
              </span>
              <span className="text-xs text-[#71717A]">
                {onlineCount === panels.length
                  ? '全部探测正常 · 自动扫描 panels/'
                  : '部分服务待启动 · 自动扫描 panels/'}
              </span>
            </div>

            <DotMatrixChart
              heights={serviceDots}
              accentRange={[14, 21]}
              accentColor="green"
            />
          </div>

          {/* Card 3: Background Tasks */}
          <button
            type="button"
            onClick={() => onOpenTasks(firstRunning?.id, firstRunning ? 'running' : 'all')}
            className="sd-card-interactive flex h-[192px] flex-col justify-between rounded-[18px] border border-[#EAEAEF] bg-white px-5 py-[18px] text-left cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-[#2563EB] text-white">
                  <Terminal className="h-[11px] w-[11px]" strokeWidth={2.4} />
                </span>
                <span className="text-[13px] font-medium text-[#71717A]">后台耗时任务</span>
              </div>
              {runningTasks.length > 0 ? (
                <span className="rounded-[6px] bg-[#FFF3E8] px-2 py-[3px] text-[11px] font-medium text-[#C2410C]">
                  {runningTasks.length} 运行中
                </span>
              ) : (
                <span className="rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-[3px] text-[11px] font-medium text-[#71717A]">
                  空闲
                </span>
              )}
            </div>

            <div className="flex flex-col gap-0.5">
              <span className="font-sans text-[34px] font-semibold leading-none tracking-[-0.03em] text-[#111114] tabular-nums">
                {firstRunning
                  ? firstRunning.progress !== null
                    ? `${firstRunning.progress}%`
                    : `${runningTasks.length}`
                  : `${completedTasks.length}`}
              </span>
              <span className="truncate text-xs text-[#71717A]">
                {firstRunning
                  ? `${firstRunning.label || `${firstRunning.panel} / ${firstRunning.action}`} · 独立进程托管`
                  : '暂无进行中任务 · 点击查看历史执行日志'}
              </span>
            </div>

            <DotMatrixChart
              heights={taskProgressCols}
              accentRange={taskAccentEnd >= 0 ? [0, taskAccentEnd] : [-1, -1]}
              accentColor="orange"
            />
          </button>
        </div>

        {/* 3. Inline Section Switcher (Fintrack "My Finances | Summary | Budget Board" pattern) */}
        <div className="sd-stagger-2 flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3.5">
            <h2 className="text-[18px] font-bold text-[#111114]">服务与任务</h2>
            <span className="h-4 w-px bg-[#EAEAEF]" />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={cn(
                  'sd-pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] cursor-pointer',
                  viewMode === 'grid'
                    ? 'bg-[#F1F1F4] font-medium text-[#111114]'
                    : 'text-[#71717A] hover:text-[#111114]'
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>服务网格</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'sd-pressable inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-[#F1F1F4] font-medium text-[#111114]'
                    : 'text-[#71717A] hover:text-[#111114]'
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>列表视图</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={cn(
                  'sd-pressable inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] cursor-pointer',
                  viewMode === 'board'
                    ? 'bg-[#F1F1F4] font-medium text-[#111114]'
                    : 'text-[#71717A] hover:text-[#111114]'
                )}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>分组看板</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenTasks(undefined, 'all')}
            className="text-xs font-medium text-[#71717A] transition-colors hover:text-[#111114] cursor-pointer"
          >
            查看全部任务 →
          </button>
        </div>

        {/* 4. Default Service Grid View OR Board View OR List View */}
        {viewMode === 'grid' ? (
          filteredPanels.length === 0 ? (
            <div
              key="grid-empty"
              className="sd-view-enter rounded-xl border border-[#EAEAEF] bg-white px-4 py-12 text-center text-xs text-[#9A9AA6]"
            >
              {query ? '无匹配服务' : '暂无服务板块'}
            </div>
          ) : (
            <div
              key="grid"
              className="sd-view-enter grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {filteredPanels.map((p) => {
                const running = runningByPanel.get(p.id);
                const badgeClass = running
                  ? 'bg-[#FFF3E8] text-[#C2410C]'
                  : p.status === 'running'
                    ? 'bg-[#EAFBF0] text-[#15803D]'
                    : p.status === 'warning'
                      ? 'bg-[#FFF3E8] text-[#C2410C]'
                      : 'bg-[#F1F1F4] text-[#71717A]';
                const badgeLabel = running
                  ? running.progress !== null
                    ? `进行中 ${running.progress}%`
                    : '任务中'
                  : p.statusText || (p.status === 'running' ? '运行中' : '未运行');

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPanel(p.id)}
                    className="sd-card-interactive group flex w-full flex-col gap-2.5 rounded-xl border border-[#EAEAEF] bg-white px-4 pb-3 pt-3.5 text-left sd-shadow-xs cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2">
                        <PanelIcon
                          panelId={p.id}
                          iconUrl={p.iconUrl}
                          iconName={p.iconName}
                          iconColor={p.iconColor}
                          size="sm"
                        />
                        <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-[#71717A] uppercase">
                          {p.category}
                        </span>
                      </span>
                      <span className={cn('rounded-[6px] px-2 py-[3px] text-[11px] font-medium', badgeClass)}>
                        {badgeLabel}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <span className="truncate text-[13px] text-[#71717A]">{p.name}</span>
                      <div className="flex items-baseline gap-2">
                        <span className="truncate text-[20px] font-semibold tracking-[-0.02em] text-[#111114] tabular-nums">
                          {p.port ? `:${p.port}` : p.version || p.id}
                        </span>
                        {p.port && p.version && (
                          <span className="font-mono text-[11px] text-[#9A9AA6]">{p.version}</span>
                        )}
                      </div>
                    </div>

                    <div className="h-px w-full bg-[#EFEFF3]" />

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate font-mono text-[#71717A]">
                        {p.path} · {p.actionsCount} 脚本
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#111114] transition-transform duration-200 group-hover:translate-x-0.5">
                        打开面板 →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : viewMode === 'board' ? (
          <div
            key="board"
            className="sd-view-enter grid grid-cols-1 items-start gap-4 lg:grid-cols-3"
          >
            {/* Tray 1: Running Services */}
            <section className="flex flex-col gap-2.5 rounded-2xl border border-[#EFEFF3] bg-[#F5F5F7] p-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Inbox className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.75} />
                  <span className="text-[13px] font-medium text-[#111114]">运行中服务</span>
                  <span className="rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#71717A]">
                    {onlinePanels.length}
                  </span>
                </div>
                <span className="text-xs tracking-widest text-[#9A9AA6]">•••</span>
              </div>

              {onlinePanels.length === 0 ? (
                <div className="rounded-xl border border-[#EAEAEF] bg-white px-4 py-6 text-center text-xs text-[#9A9AA6]">
                  {query ? '无匹配服务' : '暂无处于空闲运行态的服务'}
                </div>
              ) : (
                onlinePanels.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPanel(p.id)}
                    className="sd-card-interactive group flex w-full flex-col gap-2.5 rounded-xl border border-[#EAEAEF] bg-white px-4 pb-3 pt-3.5 text-left sd-shadow-xs cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2">
                        <PanelIcon
                          panelId={p.id}
                          iconUrl={p.iconUrl}
                          iconName={p.iconName}
                          iconColor={p.iconColor}
                          size="sm"
                        />
                        <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-[#71717A] uppercase">
                          {p.category}
                        </span>
                      </span>
                      <span className="rounded-[6px] bg-[#EAFBF0] px-2 py-[3px] text-[11px] font-medium text-[#15803D]">
                        {p.statusText || '运行中'}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <span className="truncate text-[13px] text-[#71717A]">{p.name}</span>
                      <div className="flex items-baseline gap-2">
                        <span className="truncate text-[20px] font-semibold tracking-[-0.02em] text-[#111114] tabular-nums">
                          {p.port ? `:${p.port}` : p.version || p.id}
                        </span>
                        {p.port && p.version && (
                          <span className="font-mono text-[11px] text-[#9A9AA6]">{p.version}</span>
                        )}
                      </div>
                    </div>

                    <div className="h-px w-full bg-[#EFEFF3]" />

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate font-mono text-[#71717A]">
                        {p.path} · {p.actionsCount} 脚本
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#111114] transition-transform duration-200 group-hover:translate-x-0.5">
                        打开面板 →
                      </span>
                    </div>
                  </button>
                ))
              )}
            </section>

            {/* Tray 2: Active Tasks & Other Services */}
            <section className="flex flex-col gap-2.5 rounded-2xl border border-[#EFEFF3] bg-[#F5F5F7] p-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Box className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.75} />
                  <span className="text-[13px] font-medium text-[#111114]">构建与运行时</span>
                  <span className="rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#71717A]">
                    {runningTasks.length + activeOrOtherPanels.length}
                  </span>
                </div>
                <span className="text-xs tracking-widest text-[#9A9AA6]">•••</span>
              </div>

              {runningTasks.map((t) => {
                const panel = panels.find((p) => p.id === t.panel);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onOpenTasks(t.id, 'running')}
                    className="sd-card-interactive group flex w-full flex-col gap-2.5 rounded-xl border border-[#EAEAEF] bg-white px-4 pb-3 pt-3.5 text-left sd-shadow-xs cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2">
                        <PanelIcon
                          panelId={t.panel}
                          iconUrl={panel?.iconUrl}
                          iconName={panel?.iconName}
                          iconColor={panel?.iconColor || 'orange'}
                          size="sm"
                        />
                        <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-[#71717A] uppercase">
                          ASYNC · {t.panel}
                        </span>
                      </span>
                      <span className="rounded-[6px] bg-[#FFF3E8] px-2 py-[3px] text-[11px] font-medium text-[#C2410C]">
                        {t.progress !== null ? `进行中 ${t.progress}%` : '运行中'}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <span className="truncate text-[13px] text-[#71717A]">
                        {t.label || `${t.panel} / ${t.scriptFile}`}
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[20px] font-semibold tracking-[-0.02em] text-[#111114] tabular-nums">
                          {t.progress !== null ? `${t.progress}%` : '执行中'}
                        </span>
                        <span className="text-[11px] text-[#9A9AA6]">
                          {formatRelativeTime(t.startedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#FFF3E8]">
                      <div
                        className="h-full rounded-full bg-[#F97316] transition-[width] duration-500 ease-out"
                        style={{ width: `${Math.max(8, t.progress ?? 35)}%` }}
                      />
                    </div>

                    <div className="h-px w-full bg-[#EFEFF3]" />

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate font-mono text-[#71717A]">{t.endpoint}</span>
                      <span className="shrink-0 font-medium text-[#111114] transition-transform duration-200 group-hover:translate-x-0.5">
                        实时日志 →
                      </span>
                    </div>
                  </button>
                );
              })}

              {activeOrOtherPanels.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPanel(p.id)}
                  className="sd-card-interactive group flex w-full flex-col gap-2.5 rounded-xl border border-[#EAEAEF] bg-white px-4 pb-3 pt-3.5 text-left sd-shadow-xs cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <PanelIcon
                        panelId={p.id}
                        iconUrl={p.iconUrl}
                        iconName={p.iconName}
                        iconColor={p.iconColor}
                        size="sm"
                      />
                      <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-[#71717A] uppercase">
                        {p.category}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'rounded-[6px] px-2 py-[3px] text-[11px] font-medium',
                        p.status === 'running'
                          ? 'bg-[#EAFBF0] text-[#15803D]'
                          : p.status === 'warning'
                            ? 'bg-[#FFF3E8] text-[#C2410C]'
                            : 'border border-[#EAEAEF] bg-white text-[#71717A]'
                      )}
                    >
                      {p.statusText || '已就绪'}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <span className="truncate text-[13px] text-[#71717A]">{p.name}</span>
                    <span className="truncate text-[20px] font-semibold tracking-[-0.02em] text-[#111114] tabular-nums">
                      {p.version || (p.port ? `:${p.port}` : p.id)}
                    </span>
                  </div>

                  <div className="h-px w-full bg-[#EFEFF3]" />

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate font-mono text-[#71717A]">
                      {p.path} · {p.actionsCount} 脚本
                    </span>
                    <span className="shrink-0 font-medium text-[#111114] transition-transform duration-200 group-hover:translate-x-0.5">
                      管理板块 →
                    </span>
                  </div>
                </button>
              ))}

              {runningTasks.length === 0 && activeOrOtherPanels.length === 0 && (
                <div className="rounded-xl border border-[#EAEAEF] bg-white px-4 py-6 text-center text-xs text-[#9A9AA6]">
                  当前无正在构建或待处理的后台队列
                </div>
              )}
            </section>

            {/* Tray 3: Recent Script Executions */}
            <section className="flex flex-col gap-2.5 rounded-2xl border border-[#EFEFF3] bg-[#F5F5F7] p-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Clock className="h-[15px] w-[15px] text-[#52525B]" strokeWidth={1.75} />
                  <span className="text-[13px] font-medium text-[#111114]">最近脚本执行</span>
                  <span className="rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#71717A]">
                    {Math.min(completedTasks.length, 4)}
                  </span>
                </div>
                <span className="text-xs tracking-widest text-[#9A9AA6]">•••</span>
              </div>

              {completedTasks.length === 0 ? (
                <div className="rounded-xl border border-[#EAEAEF] bg-white px-4 py-6 text-center text-xs leading-relaxed text-[#9A9AA6]">
                  暂无历史脚本执行记录，在任意板块触发操作后将自动出现在此
                </div>
              ) : (
                completedTasks.slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onOpenTasks(t.id, 'completed')}
                    className="sd-card-interactive group flex w-full flex-col gap-2.5 rounded-xl border border-[#EAEAEF] bg-white px-4 pb-3 pt-3.5 text-left sd-shadow-xs cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-medium tracking-[0.06em] text-[#71717A] uppercase">
                        {t.mode.toUpperCase()} · {t.panel}
                      </span>
                      <span
                        className={cn(
                          'rounded-[6px] px-2 py-[3px] text-[11px] font-medium',
                          t.status === 'success'
                            ? 'bg-[#EAFBF0] text-[#15803D]'
                            : t.status === 'cancelled'
                              ? 'border border-[#EAEAEF] bg-white text-[#71717A]'
                              : 'bg-[#FEF2F2] text-[#DC2626]'
                        )}
                      >
                        {t.status === 'success'
                          ? '成功'
                          : t.status === 'cancelled'
                            ? '已中止'
                            : `失败 · exit ${t.exitCode ?? 1}`}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <span className="truncate font-mono text-[13px] text-[#71717A]">
                        {t.panel} / {t.scriptFile}
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[20px] font-semibold tracking-[-0.02em] text-[#111114] tabular-nums">
                          {t.durationMs !== null ? formatDuration(t.durationMs) : '—'}
                        </span>
                        <span className="text-[11px] text-[#9A9AA6]">
                          {formatRelativeTime(t.startedAt)} · exit {t.exitCode ?? 0}
                        </span>
                      </div>
                    </div>

                    <div className="h-px w-full bg-[#EFEFF3]" />

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-mono text-[#71717A]">{t.endpoint}</span>
                      <span className="shrink-0 font-medium text-[#111114]">查看输出</span>
                    </div>
                  </button>
                ))
              )}
            </section>
          </div>
        ) : (
          /* List View — Fintrack Light-Gray Tray wrapping Crisp White Rows */
          <div key="list" className="sd-view-enter flex flex-col gap-3 rounded-2xl border border-[#EFEFF3] bg-[#F5F5F7] p-3">
            <div className="hidden grid-cols-[2.2fr_1.6fr_1fr_1fr_100px] items-center gap-3 px-4 py-1 text-[11px] font-medium text-[#71717A] md:grid">
              <span>服务与目录</span>
              <span>描述</span>
              <span>端口 / 版本</span>
              <span>状态</span>
              <span className="text-right">操作</span>
            </div>

            {filteredPanels.map((p) => {
              const running = runningByPanel.get(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPanel(p.id)}
                  className="sd-card-interactive group grid grid-cols-1 items-center gap-3 rounded-xl border border-[#EAEAEF] bg-white px-4 py-3 text-left sd-shadow-xs md:grid-cols-[2.2fr_1.6fr_1fr_1fr_100px] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <PanelIcon
                      panelId={p.id}
                      iconUrl={p.iconUrl}
                      iconName={p.iconName}
                      iconColor={p.iconColor}
                      size="md"
                    />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-[13px] font-semibold text-[#111114]">
                        {p.name}
                      </span>
                      <span className="truncate font-mono text-[11px] text-[#9A9AA6]">
                        {p.path} · {p.actionsCount} 脚本
                      </span>
                    </div>
                  </div>

                  <span className="truncate text-xs text-[#71717A]">{p.description}</span>

                  <span className="font-mono text-xs text-[#52525B]">
                    {[p.port ? `:${p.port}` : '', p.version].filter(Boolean).join(' · ') || '—'}
                  </span>

                  <div>
                    <span
                      className={cn(
                        'inline-flex rounded-[6px] px-2 py-[3px] text-[11px] font-medium',
                        running
                          ? 'bg-[#FFF3E8] text-[#C2410C]'
                          : p.status === 'running'
                            ? 'bg-[#EAFBF0] text-[#15803D]'
                            : 'border border-[#EAEAEF] bg-white text-[#71717A]'
                      )}
                    >
                      {running
                        ? running.progress !== null
                          ? `运行中 ${running.progress}%`
                          : '任务中'
                        : p.statusText || '运行中'}
                    </span>
                  </div>

                  <div className="flex justify-end">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#111114] transition-transform duration-200 group-hover:translate-x-0.5">
                      <span>打开</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
