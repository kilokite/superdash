import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Folder, Lock, Square, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { PanelIcon } from '@/components/PanelIcon';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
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
  onSelectTask: (id: string | null) => void;
  onTasksChanged: () => void;
}

function TaskLogPanel({
  task,
  nowMs,
  onTasksChanged,
}: {
  task: TaskRecord;
  nowMs: number;
  onTasksChanged: () => void;
}) {
  const [logText, setLogText] = useState('');
  const [loading, setLoading] = useState(true);
  const [streaming, setStreaming] = useState(task.status === 'running');
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    setLogText('');
    setLoading(true);
    setStreaming(task.status === 'running');

    const es = new EventSource(`/api/tasks/${encodeURIComponent(task.id)}/stream`);

    const onLog = (e: MessageEvent) => {
      setLoading(false);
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
      setLoading(false);
      setStreaming(false);
      es.close();
      onTasksChanged();
    };

    es.addEventListener('log', onLog);
    es.addEventListener('done', onDone);
    es.onerror = () => {
      setLoading(false);
      setStreaming(false);
      es.close();
    };

    return () => {
      es.removeEventListener('log', onLog);
      es.removeEventListener('done', onDone);
      es.close();
    };
  }, [task.id]);

  useEffect(() => {
    if (autoScroll && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logText, autoScroll]);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await api.cancelTask(task.id);
      toast.success('任务已中止');
      onTasksChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '中止任务失败');
    } finally {
      setCancelling(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(logText);
      setCopied(true);
      toast.success('日志已复制');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('复制失败');
    }
  };

  return (
    <div className="sd-view-enter flex flex-col gap-3 px-5 pb-4 pt-1">
      {/* Running Progress Bar + Cancel */}
      {task.status === 'running' && (
        <div className="flex flex-col gap-2 rounded-xl bg-[#F7F7F9] px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-[20px] font-semibold leading-none text-[#111114] tabular-nums">
                {task.progress !== null ? `${task.progress}%` : '运行中'}
              </span>
              <span className="font-mono text-[11.5px] text-[#71717A] tabular-nums">
                已耗时 {formatElapsed(task.startedAt, nowMs)}
              </span>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="xs"
              disabled={cancelling}
              onClick={handleCancel}
              className="h-7 px-2.5 text-xs cursor-pointer"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>{cancelling ? '中止中' : '中止'}</span>
            </Button>
          </div>
          <Progress
            value={task.progress !== null ? Math.max(4, task.progress) : 28}
            className="h-1.5 bg-[#E4E4EA] [&_[data-slot=progress-indicator]]:bg-[#F97316]"
          />
        </div>
      )}

      {/* Clean Meta Strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#71717A]">
        <span className="truncate font-mono">{task.endpoint}</span>
        {task.lock && (
          <span className="inline-flex items-center gap-1 font-mono text-[#9A9AA6]">
            <Lock className="h-3 w-3" />
            <span>{task.lock}</span>
          </span>
        )}
        {task.status !== 'running' && task.exitCode !== null && (
          <span className="font-mono text-[#9A9AA6]">exit {task.exitCode}</span>
        )}
      </div>

      {/* Dark Terminal Output */}
      <div className="overflow-hidden rounded-xl bg-[#111114] text-[#E4E4E7]">
        <div className="flex items-center justify-between bg-[#18181C] px-3.5 py-2 text-[11px] text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1.5 font-mono">
            {streaming && (
              <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E] animate-pulse" />
            )}
            <span>{streaming ? '实时输出流' : '执行日志'}</span>
          </span>

          <div className="flex items-center gap-3">
            {streaming && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-white">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="h-3 w-3 accent-white"
                />
                <span>自动滚动</span>
              </label>
            )}
            <button
              type="button"
              onClick={handleCopy}
              disabled={!logText}
              className="inline-flex items-center gap-1 text-[#A1A1AA] transition-colors hover:text-white disabled:opacity-40 cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-[#22C55E]" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? '已复制' : '复制'}</span>
            </button>
          </div>
        </div>

        <pre
          ref={logRef}
          className="m-0 max-h-[280px] min-h-[72px] overflow-auto px-3.5 py-3 font-mono text-[11.5px] leading-[1.6] whitespace-pre-wrap break-all"
        >
          {logText || (loading ? '加载日志中...' : '（无输出内容）')}
        </pre>
      </div>
    </div>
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
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const wasOpenRef = useRef(false);
  const pendingSelectRef = useRef<string | null>(null);

  const panelMap = useMemo(() => new Map(panels.map((p) => [p.id, p])), [panels]);
  const runningTasks = useMemo(() => tasks.filter((t) => t.status === 'running'), [tasks]);
  const completedTasks = useMemo(() => tasks.filter((t) => t.status !== 'running'), [tasks]);

  const visibleTasks = useMemo(() => {
    if (filterTab === 'running') return runningTasks;
    if (filterTab === 'completed') return completedTasks;
    return tasks;
  }, [filterTab, runningTasks, completedTasks, tasks]);

  // Synchronize filter & default expansion whenever drawer opens or an explicit task is requested
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) {
      pendingSelectRef.current = null;
      return;
    }

    if (justOpened) {
      setFilterTab(initialFilter);
      const list =
        initialFilter === 'running'
          ? runningTasks
          : initialFilter === 'completed'
            ? completedTasks
            : tasks;

      if (selectedTaskId) {
        if (list.some((t) => t.id === selectedTaskId)) {
          setExpandedId(selectedTaskId);
          pendingSelectRef.current = null;
        } else {
          pendingSelectRef.current = selectedTaskId;
          setExpandedId(list[0]?.status === 'running' ? list[0].id : null);
        }
      } else if (list[0]?.status === 'running') {
        setExpandedId(list[0].id);
        pendingSelectRef.current = null;
      } else {
        setExpandedId(null);
        pendingSelectRef.current = null;
      }
      return;
    }

    if (selectedTaskId) {
      if (visibleTasks.some((t) => t.id === selectedTaskId)) {
        setExpandedId(selectedTaskId);
        pendingSelectRef.current = null;
      } else {
        pendingSelectRef.current = selectedTaskId;
      }
    }
  }, [open, initialFilter, selectedTaskId]);

  // Resolve deferred expansion when a newly triggered task arrives shortly after opening
  useEffect(() => {
    if (!open || !pendingSelectRef.current) return;
    if (visibleTasks.some((t) => t.id === pendingSelectRef.current)) {
      setExpandedId(pendingSelectRef.current);
      pendingSelectRef.current = null;
    }
  }, [open, visibleTasks]);

  // Keep ticking clock while drawer is open and any task is running
  useEffect(() => {
    if (!open || runningTasks.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [open, runningTasks.length]);

  const handleFilterChange = (nextTab: 'all' | 'running' | 'completed') => {
    setFilterTab(nextTab);
    const nextList =
      nextTab === 'running' ? runningTasks : nextTab === 'completed' ? completedTasks : tasks;
    if (expandedId && !nextList.some((t) => t.id === expandedId)) {
      setExpandedId(nextList[0]?.status === 'running' ? nextList[0].id : null);
    }
  };

  const handleToggleRow = (id: string) => {
    setExpandedId((cur) => {
      const next = cur === id ? null : id;
      onSelectTask(next);
      return next;
    });
  };

  const handleClear = async () => {
    try {
      const res = await api.clearCompletedTasks();
      setExpandedId((cur) => (runningTasks.some((t) => t.id === cur) ? cur : null));
      onTasksChanged();
      toast.success(`已清理 ${res.removed} 条已完成记录`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '清理失败');
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="flex w-full flex-col gap-0 border-l border-[#EFEFF3] bg-white p-0 sheet-shadow sm:max-w-[520px]"
      >
        {/* 1. Drawer Header + Filter Tabs */}
        <div className="flex shrink-0 flex-col gap-3.5 border-b border-[#EFEFF3] bg-white px-5 pb-3.5 pt-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SheetTitle className="text-[18px] font-bold tracking-tight text-[#111114]">
                后台任务
              </SheetTitle>
              {runningTasks.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFF3E8] px-2 py-0.5 text-[11px] font-medium text-[#C2410C]">
                  <span className="sd-live-dot h-1.5 w-1.5 rounded-full bg-[#F97316] text-[#F97316]" />
                  <span>{runningTasks.length} 运行中</span>
                </span>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onOpenChange(false)}
              title="关闭"
              className="h-7 w-7 text-[#52525B] hover:text-[#111114] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5F7] p-1">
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
                  onClick={() => handleFilterChange(tab.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs transition-colors cursor-pointer',
                    filterTab === tab.id
                      ? 'bg-white font-medium text-[#111114] sd-shadow-xs'
                      : 'text-[#71717A] hover:text-[#111114]'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="hidden sm:inline text-[11px] text-[#9A9AA6]">点击任务展开日志</span>
          </div>
        </div>

        {/* 2. Unified Expandable Accordion Task List */}
        <div className="flex-1 overflow-y-auto bg-white">
          {visibleTasks.length === 0 ? (
            <div className="px-5 py-16 text-center text-[13px] text-[#9A9AA6]">
              当前筛选下没有任务记录
            </div>
          ) : (
            <div className="divide-y divide-[#F1F1F4]">
              {visibleTasks.map((t) => {
                const pMeta = panelMap.get(t.panel);
                const isExpanded = expandedId === t.id;
                const isRunning = t.status === 'running';

                return (
                  <div
                    key={t.id}
                    className={cn(
                      'transition-colors',
                      isExpanded ? 'bg-[#FAFAFC]' : 'bg-white'
                    )}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => handleToggleRow(t.id)}
                      className="group relative flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#FAFAFC] cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <PanelIcon
                          panelId={t.panel}
                          iconUrl={pMeta?.iconUrl}
                          iconName={pMeta?.iconName}
                          iconColor={pMeta?.iconColor || 'charcoal'}
                          size="md"
                        />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13.5px] font-medium text-[#111114]">
                              {t.label || `${t.panel} / ${t.scriptFile}`}
                            </span>
                            {t.trigger === 'schedule' && (
                              <span className="shrink-0 rounded bg-[#EFF6FF] px-1.5 py-[1px] text-[10px] font-medium text-[#1D4ED8]">
                                定时
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 text-[11.5px] text-[#71717A]">
                            <span className="truncate font-mono">
                              {t.panel}/{t.scriptFile}
                            </span>
                            <span className="shrink-0 text-[#9A9AA6]">
                              {formatRelativeTime(t.startedAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="flex flex-col items-end gap-0.5">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-md px-2 py-[2px] text-[11px] font-medium',
                              isRunning
                                ? 'bg-[#FFF3E8] text-[#C2410C]'
                                : t.status === 'success'
                                  ? 'bg-[#EAFBF0] text-[#15803D]'
                                  : t.status === 'cancelled'
                                    ? 'bg-[#F1F1F4] text-[#71717A]'
                                    : 'bg-[#FEF2F2] text-[#DC2626]'
                            )}
                          >
                            {isRunning && (
                              <span className="sd-live-dot h-1.5 w-1.5 rounded-full bg-[#F97316] text-[#F97316]" />
                            )}
                            <span>
                              {isRunning
                                ? t.progress !== null
                                  ? `${t.progress}%`
                                  : '运行中'
                                : t.status === 'success'
                                  ? '成功'
                                  : t.status === 'cancelled'
                                    ? '已中止'
                                    : '失败'}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-[#9A9AA6] tabular-nums">
                            {isRunning
                              ? formatElapsed(t.startedAt, nowMs)
                              : t.durationMs !== null
                                ? formatDuration(t.durationMs)
                                : ''}
                          </span>
                        </div>

                        <ChevronDown
                          className={cn(
                            'h-4 w-4 shrink-0 text-[#9A9AA6] transition-transform duration-200 group-hover:text-[#52525B]',
                            isExpanded && 'rotate-180 text-[#111114]'
                          )}
                        />
                      </div>

                      {/* Subtle bottom progress indicator for collapsed running task */}
                      {isRunning && !isExpanded && (
                        <span
                          className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#F97316] transition-[width] duration-500"
                          style={{ width: `${Math.max(8, t.progress ?? 30)}%` }}
                        />
                      )}
                    </button>

                    {isExpanded && (
                      <TaskLogPanel
                        task={t}
                        nowMs={nowMs}
                        onTasksChanged={onTasksChanged}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Drawer Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#EFEFF3] bg-[#F7F7F9] px-5 py-3">
          <div className="flex items-center gap-1.5 text-[11.5px] text-[#71717A]">
            <Folder className="h-3.5 w-3.5 text-[#9A9AA6]" />
            <span className="font-mono">data/tasks/</span>
            <span className="text-[#9A9AA6]">共 {tasks.length} 条</span>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleClear}
            disabled={completedTasks.length === 0}
            className="h-8 px-3 text-xs shadow-none cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>清理已完成</span>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
