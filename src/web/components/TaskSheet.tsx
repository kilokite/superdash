import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Folder, History, Lock, X } from 'lucide-react';
import { PanelIcon } from '@/components/PanelIcon';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { api, type PanelInfo, type TaskRecord } from '@/lib/api';
import { formatDuration, formatElapsed, formatRelativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';

interface TaskSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  panels: PanelInfo[];
  tasks: TaskRecord[];
  selectedTaskId: string | null;
  initialFilter?: 'all' | 'running' | 'completed';
  onSelectTask: (id: string) => void;
  onTasksChanged: () => void;
}

/** True Stopwatch SVG icon (matches user feedback on Figma node 33:225) */
function StopwatchIcon({ className }: { className?: string }) {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <line x1="10" y1="2.5" x2="14" y2="2.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <line x1="12" y1="2.5" x2="12" y2="5.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <line x1="17.8" y1="7.6" x2="19.8" y2="5.6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="14" r="7.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12 14L14.8 11.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function TaskSheet({
  open,
  onOpenChange,
  panels,
  tasks,
  selectedTaskId,
  initialFilter = 'all',
  onSelectTask,
  onTasksChanged,
}: TaskSheetProps) {
  const [filterTab, setFilterTab] = useState<'all' | 'running' | 'completed'>(initialFilter);
  const [logText, setLogText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedLog, setCopiedLog] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cancelling, setCancelling] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (open) setFilterTab(initialFilter);
  }, [open, initialFilter]);

  const panelMap = useMemo(() => new Map(panels.map((p) => [p.id, p])), [panels]);
  const runningTasks = useMemo(() => tasks.filter((t) => t.status === 'running'), [tasks]);
  const completedTasks = useMemo(() => tasks.filter((t) => t.status !== 'running'), [tasks]);

  const visibleTasks = useMemo(() => {
    if (filterTab === 'running') return runningTasks;
    if (filterTab === 'completed') return completedTasks;
    return tasks;
  }, [filterTab, runningTasks, completedTasks, tasks]);

  const activeTask = useMemo(() => {
    if (selectedTaskId) {
      const found = visibleTasks.find((t) => t.id === selectedTaskId);
      if (found) return found;
    }
    if (filterTab === 'completed') return completedTasks[0] || null;
    return runningTasks[0] || visibleTasks[0] || null;
  }, [visibleTasks, selectedTaskId, filterTab, runningTasks, completedTasks]);

  useEffect(() => {
    if (!open || runningTasks.length === 0) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open, runningTasks.length]);

  useEffect(() => {
    if (!open || !activeTask) {
      setLogText('');
      setStreaming(false);
      return;
    }

    setLogText('');
    setStreaming(activeTask.status === 'running');
    const es = new EventSource(`/api/tasks/${encodeURIComponent(activeTask.id)}/stream`);

    const onLog = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data) as { text?: string };
        if (data.text) {
          setLogText((prev) => prev + data.text);
        }
      } catch {
        setLogText((prev) => prev + e.data);
      }
    };

    const onDone = () => {
      setStreaming(false);
      es.close();
      onTasksChanged();
    };

    es.addEventListener('log', onLog);
    es.addEventListener('done', onDone);
    es.onerror = () => {
      setStreaming(false);
      es.close();
    };

    return () => {
      es.removeEventListener('log', onLog);
      es.removeEventListener('done', onDone);
      es.close();
    };
  }, [open, activeTask?.id]);

  useEffect(() => {
    if (autoScroll && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logText, autoScroll]);

  const handleCancel = async (id: string) => {
    setCancelling(true);
    try {
      await api.cancelTask(id);
      onTasksChanged();
    } finally {
      setCancelling(false);
    }
  };

  const handleClear = async () => {
    await api.clearCompletedTasks();
    onTasksChanged();
  };

  const handleCopyLog = async () => {
    try {
      await navigator.clipboard.writeText(logText);
      setCopiedLog(true);
      setTimeout(() => setCopiedLog(false), 1600);
    } catch {
      // ignore
    }
  };

  const historyList = useMemo(
    () => visibleTasks.filter((t) => t.id !== activeTask?.id),
    [visibleTasks, activeTask?.id]
  );

  const activePanelMeta = activeTask ? panelMap.get(activeTask.panel) : undefined;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="flex w-full flex-col gap-0 border-l border-[#EAEAEF] bg-white p-0 sheet-shadow sm:max-w-[480px]"
      >
        {/* 1. Drawer Header + Inline Filter Tabs */}
        <div className="flex shrink-0 flex-col gap-3.5 border-b border-[#EFEFF3] bg-white px-6 pb-3.5 pt-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SheetTitle className="text-[18px] font-bold tracking-tight text-[#111114]">
                后台任务
              </SheetTitle>
              {runningTasks.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFF3E8] px-2 py-1 text-[11px] font-medium text-[#C2410C]">
                  <span className="sd-live-dot h-1.5 w-1.5 rounded-full bg-[#F97316] text-[#F97316]" />
                  <span>{runningTasks.length} 运行中</span>
                </span>
              ) : (
                <span className="rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#71717A]">
                  全部空闲
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              title="关闭"
              className="sd-pressable flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAEAEF] bg-white text-[#52525B] sd-shadow-xs hover:border-[#DCDCE4] hover:text-[#111114] cursor-pointer"
            >
              <X className="h-[14px] w-[14px]" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: `全部 ${tasks.length}` },
                  { id: 'running', label: `运行中 ${runningTasks.length}` },
                  { id: 'completed', label: `已完成 ${completedTasks.length}` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={cn(
                    'sd-pressable rounded-[7px] px-2.5 py-1 text-xs cursor-pointer',
                    filterTab === tab.id
                      ? 'bg-[#F1F1F4] font-medium text-[#111114]'
                      : 'text-[#71717A] hover:text-[#111114]'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="hidden sm:inline text-[11px] text-[#9A9AA6]">
              独立进程托管 · 刷新不中断
            </span>
          </div>
        </div>

        {/* 2. Scrollable Body */}
        <div className="flex flex-1 flex-col gap-4.5 overflow-y-auto bg-white px-5 py-4.5">
          {!activeTask ? (
            <div className="rounded-2xl border border-[#EAEAEF] bg-[#F7F7F9] px-5 py-12 text-center text-[13px] text-[#71717A]">
              当前筛选下没有任务记录
            </div>
          ) : (
            /* Hero Active Task Card (matches finalized Figma 31:229 — box-free subtitle & lock/stopwatch footer) */
            <div className="flex flex-col gap-3.5 rounded-2xl border border-[#EAEAEF] bg-white px-[18px] pb-3.5 pt-[18px] sd-shadow-xs">
              {/* Task Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <PanelIcon
                    panelId={activeTask.panel}
                    iconUrl={activePanelMeta?.iconUrl}
                    iconName={activePanelMeta?.iconName}
                    iconColor={activePanelMeta?.iconColor || 'orange'}
                    size="lg"
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-1.5 truncate font-mono text-[14px] font-semibold text-[#111114]">
                      <span className="truncate">{activeTask.panel} / {activeTask.scriptFile}</span>
                      {activeTask.trigger === 'schedule' && (
                        <span className="shrink-0 rounded-[5px] bg-[#EFF6FF] px-1.5 py-[1px] font-sans text-[10px] font-medium text-[#1D4ED8]">
                          定时
                        </span>
                      )}
                    </span>
                    <span className="truncate font-mono text-[11px] text-[#71717A]">
                      {activeTask.endpoint}
                    </span>
                  </div>
                </div>

                {activeTask.status === 'running' ? (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => handleCancel(activeTask.id)}
                    className="sd-pressable inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50 cursor-pointer"
                  >
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#DC2626]" />
                    <span>中止</span>
                  </button>
                ) : activeTask.status === 'success' ? (
                  <span className="shrink-0 rounded-[6px] bg-[#EAFBF0] px-2 py-1 text-[11px] font-medium text-[#15803D]">
                    成功
                  </span>
                ) : activeTask.status === 'cancelled' ? (
                  <span className="shrink-0 rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-1 text-[11px] font-medium text-[#71717A]">
                    已中止
                  </span>
                ) : (
                  <span className="shrink-0 rounded-[6px] bg-[#FEF2F2] px-2 py-1 text-[11px] font-medium text-[#DC2626]">
                    失败 · exit {activeTask.exitCode ?? 1}
                  </span>
                )}
              </div>

              {/* Hero Progress Section (for running tasks) */}
              {activeTask.status === 'running' && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-sans text-[28px] font-semibold leading-none tracking-[-0.03em] text-[#111114] tabular-nums">
                      {activeTask.progress !== null ? `${activeTask.progress}%` : '执行中'}
                    </span>
                    <span className="truncate text-xs text-[#71717A]">
                      {activeTask.label || '正在后台执行脚本...'}
                    </span>
                  </div>
                  <div className="h-[6px] w-full overflow-hidden rounded-full bg-[#FFF3E8]">
                    <div
                      className="h-full rounded-full bg-[#F97316] transition-[width] duration-500 ease-out"
                      style={{ width: `${Math.max(8, activeTask.progress ?? 30)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Live SSE Terminal Console */}
              <div className="flex flex-col gap-2.5 rounded-xl bg-[#111114] px-3.5 pb-3 pt-2.5">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        streaming ? 'bg-[#16A34A] animate-pulse' : 'bg-[#71717A]'
                      )}
                    />
                    <span className="text-[11px] font-medium text-[#E4E4E7]">
                      {streaming ? '实时输出' : '历史日志'}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[10px] font-medium',
                        streaming ? 'text-[#16A34A]' : 'text-[#9A9AA6]'
                      )}
                    >
                      {streaming ? 'SSE LIVE' : 'SAVED'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAutoScroll((v) => !v)}
                      className={cn(
                        'text-[10px] transition-colors cursor-pointer',
                        autoScroll ? 'text-[#E4E4E7]' : 'text-[#71717A] hover:text-[#A1A1AA]'
                      )}
                    >
                      自动滚屏
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLog}
                      className="inline-flex items-center gap-1 text-[10px] text-[#9A9AA6] transition-colors hover:text-[#E4E4E7] cursor-pointer"
                    >
                      {copiedLog ? (
                        <Check className="h-[11px] w-[11px] text-[#4ADE80]" />
                      ) : (
                        <Copy className="h-[11px] w-[11px]" />
                      )}
                      <span>{copiedLog ? '已复制' : '复制'}</span>
                    </button>
                  </div>
                </div>

                <pre
                  ref={logRef}
                  className="max-h-[220px] min-h-[116px] overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-[18px] text-[#E4E4E7]"
                >
                  {logText || '等待脚本输出...'}
                </pre>
              </div>

              {/* Clean Box-Free Footer: Left [🔒 lock] / Right [⏱ elapsed] */}
              <div className="flex items-center justify-between border-t border-[#EFEFF3] pt-3 text-xs text-[#71717A]">
                <div className="flex items-center gap-1.5 font-mono">
                  {activeTask.lock ? (
                    <>
                      <Lock className="h-3 w-3 text-[#71717A]" strokeWidth={1.9} />
                      <span>{activeTask.lock}</span>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#9A9AA6]">{activeTask.id}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 font-mono font-medium tabular-nums">
                  <StopwatchIcon className="text-[#71717A]" />
                  <span>
                    {activeTask.status === 'running'
                      ? formatElapsed(activeTask.startedAt, nowMs)
                      : formatDuration(activeTask.durationMs)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* History Tray (#F5F5F7 outer tray + clickable white service-coded cards) */}
          {historyList.length > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl border border-[#EFEFF3] bg-[#F5F5F7] p-3">
              <div className="flex items-center justify-between px-1 pb-0.5">
                <div className="flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-[#52525B]" strokeWidth={1.8} />
                  <span className="text-[13px] font-medium text-[#111114]">最近执行记录</span>
                  <span className="rounded-[6px] border border-[#EAEAEF] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#71717A]">
                    {historyList.length}
                  </span>
                </div>
                <span className="text-[11px] text-[#9A9AA6]">点击切换日志</span>
              </div>

              {historyList.map((t) => {
                const pMeta = panelMap.get(t.panel);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTask(t.id)}
                    className="sd-card-interactive flex w-full items-center justify-between gap-3 rounded-xl border border-[#EAEAEF] bg-white px-3.5 py-3 text-left sd-shadow-xs cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PanelIcon
                        panelId={t.panel}
                        iconUrl={pMeta?.iconUrl}
                        iconName={pMeta?.iconName}
                        iconColor={pMeta?.iconColor || 'charcoal'}
                        size="md"
                      />
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex items-center gap-1.5 truncate text-[13px] font-medium text-[#111114]">
                          <span className="truncate">{t.label || `${t.panel} / ${t.scriptFile}`}</span>
                          {t.trigger === 'schedule' && (
                            <span className="shrink-0 rounded-[5px] bg-[#EFF6FF] px-1.5 py-[1px] text-[10px] font-medium text-[#1D4ED8]">
                              定时
                            </span>
                          )}
                        </span>
                        <span className="truncate font-mono text-[11px] text-[#71717A]">
                          {t.panel} / {t.scriptFile}{' '}
                          <span className="font-sans text-[#9A9AA6]">
                            · {formatRelativeTime(t.startedAt)}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={cn(
                          'rounded-[6px] px-2 py-[2px] text-[11px] font-medium',
                          t.status === 'running'
                            ? 'bg-[#FFF3E8] text-[#C2410C]'
                            : t.status === 'success'
                              ? 'bg-[#EAFBF0] text-[#15803D]'
                              : t.status === 'cancelled'
                                ? 'border border-[#EAEAEF] bg-white text-[#71717A]'
                                : 'bg-[#FEF2F2] text-[#DC2626]'
                        )}
                      >
                        {t.status === 'running'
                          ? t.progress !== null
                            ? `${t.progress}%`
                            : '运行中'
                          : t.status === 'success'
                            ? '成功'
                            : t.status === 'cancelled'
                              ? '已中止'
                              : `失败 · exit ${t.exitCode ?? 1}`}
                      </span>
                      <span className="font-mono text-[11px] text-[#9A9AA6] tabular-nums">
                        {t.durationMs !== null ? formatDuration(t.durationMs) : '进行中'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Drawer Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#EFEFF3] bg-[#F7F7F9] px-5 py-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[#71717A]">
            <Folder className="h-[13px] w-[13px] text-[#9A9AA6]" />
            <span>
              <span className="font-mono">data/tasks/</span> · 已存 {tasks.length} / 50 条
            </span>
          </div>

          <button
            type="button"
            onClick={handleClear}
            disabled={completedTasks.length === 0}
            className="sd-pressable h-8 rounded-lg border border-[#EAEAEF] bg-white px-3 text-xs font-medium text-[#111114] sd-shadow-xs hover:border-[#DCDCE4] disabled:opacity-45 cursor-pointer"
          >
            清理已完成
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
