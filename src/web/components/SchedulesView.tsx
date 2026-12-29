import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  FileCode2,
  Globe,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { PanelIcon } from '@/components/PanelIcon';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { api, type ScheduleItem } from '@/lib/api';
import { previewCronSync } from '@/lib/cron';
import { formatDuration, formatRelativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';

interface SchedulesViewProps {
  schedules: ScheduleItem[];
  timezone: string;
  onSchedulesChanged: () => void;
  onSelectPanel: (panelId: string) => void;
  onOpenTasks: (taskId?: string, initialTab?: 'all' | 'running' | 'completed') => void;
  onOpenAgentDoc: () => void;
}

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Shanghai', label: 'Asia/Shanghai (UTC+8)' },
  { value: 'UTC', label: 'UTC (+0)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (UTC+9)' },
  { value: 'America/New_York', label: 'America/New_York' },
  { value: 'Europe/London', label: 'Europe/London' },
];

const CRON_PRESETS = [
  { label: '每 15 分钟', cron: '*/15 * * * *' },
  { label: '每小时', cron: '0 * * * *' },
  { label: '每天 03:00', cron: '0 3 * * *' },
  { label: '每周日 04:00', cron: '0 4 * * 0' },
  { label: '每月 1 日 02:00', cron: '0 2 1 * *' },
];

const WEEKDAYS = [
  { num: 1, label: '周一' },
  { num: 2, label: '周二' },
  { num: 3, label: '周三' },
  { num: 4, label: '周四' },
  { num: 5, label: '周五' },
  { num: 6, label: '周六' },
  { num: 0, label: '周日' },
];

function formatInTz(iso: string, timeZone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hour12: false,
    }).format(d);
  } catch {
    return d.toLocaleString('zh-CN', { hour12: false });
  }
}

function formatCountdown(iso: string, nowMs: number): string {
  const diffSec = Math.floor((new Date(iso).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return '即将执行';
  if (diffSec < 60) return `${diffSec} 秒后`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} 分钟后`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins > 0 ? `${hrs} 小时 ${remMins} 分后` : `${hrs} 小时后`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days} 天 ${remHrs} 小时后` : `${days} 天后`;
}

type BuilderMode = 'minutes' | 'hours' | 'daily' | 'weekly' | 'monthly';

function parseBuilderState(cron: string): {
  mode: BuilderMode;
  everyMin: number;
  everyHour: number;
  hour: number;
  minute: number;
  weekdays: number[];
  dayOfMonth: number;
} {
  const fallback = {
    mode: 'daily' as BuilderMode,
    everyMin: 15,
    everyHour: 6,
    hour: 3,
    minute: 0,
    weekdays: [0],
    dayOfMonth: 1,
  };
  const parts = cron.trim().replace(/\s+/g, ' ').split(' ');
  if (parts.length !== 5) return fallback;
  const [m, h, dom, mon, dow] = parts;
  if (mon !== '*') return fallback;

  if (/^\*\/(\d+)$/.test(m) && h === '*' && dom === '*' && dow === '*') {
    return { ...fallback, mode: 'minutes', everyMin: Math.max(1, Math.min(59, Number(m.slice(2)))) };
  }
  if (/^\d+$/.test(m) && /^\*\/(\d+)$/.test(h) && dom === '*' && dow === '*') {
    return {
      ...fallback,
      mode: 'hours',
      minute: Number(m),
      everyHour: Math.max(1, Math.min(23, Number(h.slice(2)))),
    };
  }
  if (/^\d+$/.test(m) && h === '*' && dom === '*' && dow === '*') {
    return { ...fallback, mode: 'hours', minute: Number(m), everyHour: 1 };
  }
  if (/^\d+$/.test(m) && /^\d+$/.test(h) && dom === '*' && dow === '*') {
    return { ...fallback, mode: 'daily', hour: Number(h), minute: Number(m) };
  }
  if (/^\d+$/.test(m) && /^\d+$/.test(h) && dom === '*' && /^[\d,]+$/.test(dow)) {
    const days = dow
      .split(',')
      .map((x) => (Number(x) === 7 ? 0 : Number(x)))
      .filter((x) => !Number.isNaN(x) && x >= 0 && x <= 6);
    return {
      ...fallback,
      mode: 'weekly',
      hour: Number(h),
      minute: Number(m),
      weekdays: days.length > 0 ? [...new Set(days)] : [0],
    };
  }
  if (/^\d+$/.test(m) && /^\d+$/.test(h) && /^\d+$/.test(dom) && dow === '*') {
    return {
      ...fallback,
      mode: 'monthly',
      hour: Number(h),
      minute: Number(m),
      dayOfMonth: Math.max(1, Math.min(31, Number(dom))),
    };
  }
  return fallback;
}

function buildCronFromState(st: ReturnType<typeof parseBuilderState>): string {
  const min = Math.max(0, Math.min(59, Math.floor(st.minute || 0)));
  const hr = Math.max(0, Math.min(23, Math.floor(st.hour || 0)));
  if (st.mode === 'minutes') {
    const n = Math.max(1, Math.min(59, Math.floor(st.everyMin || 15)));
    return n === 1 ? '* * * * *' : `*/${n} * * * *`;
  }
  if (st.mode === 'hours') {
    const n = Math.max(1, Math.min(23, Math.floor(st.everyHour || 1)));
    return n === 1 ? `${min} * * * *` : `${min} */${n} * * *`;
  }
  if (st.mode === 'daily') return `${min} ${hr} * * *`;
  if (st.mode === 'weekly') {
    const days = st.weekdays.length > 0 ? st.weekdays : [0];
    return `${min} ${hr} * * ${days.join(',')}`;
  }
  const dom = Math.max(1, Math.min(31, Math.floor(st.dayOfMonth || 1)));
  return `${min} ${hr} ${dom} * *`;
}

function ScheduleEditDialog({
  schedule,
  timezone,
  onClose,
  onSaved,
}: {
  schedule: ScheduleItem | null;
  timezone: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [cronText, setCronText] = useState(schedule?.cron || '0 3 * * *');
  const [builder, setBuilder] = useState(() => parseBuilderState(schedule?.cron || '0 3 * * *'));
  const [saving, setSaving] = useState(false);

  // Sync synchronously when schedule changes before render settles
  const [prevKey, setPrevKey] = useState<string | null>(null);
  const curKey = schedule ? `${schedule.key}@${schedule.cron}` : null;
  if (curKey !== prevKey) {
    setPrevKey(curKey);
    if (schedule) {
      setCronText(schedule.cron);
      setBuilder(parseBuilderState(schedule.cron));
    }
  }

  // Synchronous local Cron validation & next 3 runs -> ZERO dialog height jump on open!
  const preview = useMemo(() => previewCronSync(cronText, timezone, 3), [cronText, timezone]);

  const updateBuilder = (patch: Partial<ReturnType<typeof parseBuilderState>>) => {
    const next = { ...builder, ...patch };
    setBuilder(next);
    setCronText(buildCronFromState(next));
  };

  const toggleWeekday = (num: number) => {
    const exists = builder.weekdays.includes(num);
    const nextDays = exists
      ? builder.weekdays.filter((d) => d !== num)
      : [...builder.weekdays, num];
    if (nextDays.length === 0) return;
    updateBuilder({ weekdays: nextDays });
  };

  const handleSave = async () => {
    if (!schedule || !preview.valid) return;
    setSaving(true);
    try {
      await api.updateSchedule(schedule.panel, schedule.id, { cron: cronText.trim() });
      toast.success(`「${schedule.name}」执行周期已更新`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存执行周期失败');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    if (!schedule) return;
    setCronText(schedule.defaultCron);
    setBuilder(parseBuilderState(schedule.defaultCron));
  };

  const isDefault = schedule ? cronText.trim() === schedule.defaultCron : true;

  return (
    <Dialog open={Boolean(schedule)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[520px] rounded-2xl border-0 bg-white p-6 dialog-shadow">
        {schedule && (
          <>
            <DialogHeader className="gap-1.5">
              <DialogTitle className="flex items-center gap-2.5 text-[16px] font-semibold text-[#111114]">
                <PanelIcon
                  panelId={schedule.panel}
                  iconUrl={schedule.panelIconUrl}
                  iconName={schedule.panelIconName}
                  iconColor={schedule.panelIconColor}
                  size="sm"
                />
                <span>{schedule.name}</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-[#71717A]">
                {schedule.panelName} / <span className="font-mono">actions/{schedule.scriptFile || schedule.action}</span>（{timezone}）
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4 py-1">
              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                {CRON_PRESETS.map((p) => (
                  <Button
                    key={p.cron}
                    type="button"
                    size="xs"
                    variant={cronText.trim() === p.cron ? 'default' : 'secondary'}
                    onClick={() => {
                      setCronText(p.cron);
                      setBuilder(parseBuilderState(p.cron));
                    }}
                    className="h-7 rounded-lg px-2.5 text-xs shadow-none cursor-pointer"
                  >
                    {p.label}
                  </Button>
                ))}
              </div>

              {/* Visual Cycle Builder — flat tonal surface, no border */}
              <div className="flex flex-col gap-3 rounded-xl bg-[#F5F5F7] p-3.5">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['minutes', '按分钟'],
                      ['hours', '按小时'],
                      ['daily', '每天'],
                      ['weekly', '每周'],
                      ['monthly', '每月'],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateBuilder({ mode: m })}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                        builder.mode === m
                          ? 'bg-white text-[#111114] sd-shadow-xs'
                          : 'text-[#71717A] hover:text-[#111114]'
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {builder.mode === 'minutes' && (
                  <div className="flex items-center gap-2 text-xs text-[#52525B]">
                    <span>每隔</span>
                    <Input
                      type="number"
                      min={1}
                      max={59}
                      value={builder.everyMin}
                      onChange={(e) => updateBuilder({ everyMin: Number(e.target.value) })}
                      className="h-8 w-16 border-0 bg-white text-center font-mono text-xs shadow-none"
                    />
                    <span>分钟执行一次</span>
                  </div>
                )}

                {builder.mode === 'hours' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                    <span>每隔</span>
                    <Input
                      type="number"
                      min={1}
                      max={23}
                      value={builder.everyHour}
                      onChange={(e) => updateBuilder({ everyHour: Number(e.target.value) })}
                      className="h-8 w-16 border-0 bg-white text-center font-mono text-xs shadow-none"
                    />
                    <span>小时，在第</span>
                    <Input
                      type="number"
                      min={0}
                      max={59}
                      value={builder.minute}
                      onChange={(e) => updateBuilder({ minute: Number(e.target.value) })}
                      className="h-8 w-16 border-0 bg-white text-center font-mono text-xs shadow-none"
                    />
                    <span>分触发</span>
                  </div>
                )}

                {(builder.mode === 'daily' || builder.mode === 'weekly' || builder.mode === 'monthly') && (
                  <div className="flex flex-col gap-2.5">
                    {builder.mode === 'weekly' && (
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map((w) => {
                          const active = builder.weekdays.includes(w.num);
                          return (
                            <Button
                              key={w.num}
                              type="button"
                              size="xs"
                              variant={active ? 'default' : 'ghost'}
                              onClick={() => toggleWeekday(w.num)}
                              className={cn(
                                'h-7 rounded-md px-2.5 text-xs shadow-none cursor-pointer',
                                !active && 'bg-white text-[#52525B] hover:bg-white/80'
                              )}
                            >
                              {w.label}
                            </Button>
                          );
                        })}
                      </div>
                    )}

                    {builder.mode === 'monthly' && (
                      <div className="flex items-center gap-2 text-xs text-[#52525B]">
                        <span>每月第</span>
                        <Input
                          type="number"
                          min={1}
                          max={31}
                          value={builder.dayOfMonth}
                          onChange={(e) => updateBuilder({ dayOfMonth: Number(e.target.value) })}
                          className="h-8 w-16 border-0 bg-white text-center font-mono text-xs shadow-none"
                        />
                        <span>日</span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-xs text-[#52525B]">
                      <span>执行时间</span>
                      <Input
                        type="number"
                        min={0}
                        max={23}
                        value={builder.hour}
                        onChange={(e) => updateBuilder({ hour: Number(e.target.value) })}
                        className="h-8 w-16 border-0 bg-white text-center font-mono text-xs shadow-none"
                      />
                      <span className="font-mono">:</span>
                      <Input
                        type="number"
                        min={0}
                        max={59}
                        value={builder.minute}
                        onChange={(e) => updateBuilder({ minute: Number(e.target.value) })}
                        className="h-8 w-16 border-0 bg-white text-center font-mono text-xs shadow-none"
                      />
                      <span className="text-[#9A9AA6]">24 小时制</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Cron Expression Input */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#52525B]">
                  Cron 表达式（分 时 日 月 周）
                </label>
                <Input
                  type="text"
                  value={cronText}
                  onChange={(e) => setCronText(e.target.value)}
                  placeholder="0 3 * * *"
                  className="h-9 bg-[#F7F7F9] border-0 font-mono text-[13px] shadow-none focus-visible:bg-white"
                />
              </div>

              {/* Fixed-height Synchronous Preview — NEVER jumps dialog size */}
              <div
                className={cn(
                  'min-h-[106px] rounded-xl px-3.5 py-3 text-xs',
                  preview.valid
                    ? 'bg-[#ECFDF5]/75 text-[#065F46]'
                    : 'bg-[#FEF2F2] text-[#B91C1C]'
                )}
              >
                {preview.valid ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                      <span>{preview.label}</span>
                    </div>
                    <div className="flex flex-col gap-0.5 pl-5 font-mono text-[11px] text-[#047857]/85">
                      {preview.nextRuns.map((iso, i) => (
                        <span key={i}>
                          {i + 1}. {formatInTz(iso, timezone)}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 pt-1">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{preview.error || 'Cron 表达式格式不正确'}</span>
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="flex items-center justify-between gap-2 sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isDefault}
                onClick={handleResetDefault}
                className="text-xs text-[#71717A] hover:text-[#111114] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>恢复默认</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onClose}
                  className="text-xs cursor-pointer"
                >
                  取消
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={saving || !preview.valid}
                  onClick={handleSave}
                  className="text-xs cursor-pointer"
                >
                  {saving ? '保存中...' : '保存周期'}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function SchedulesView({
  schedules,
  timezone,
  onSchedulesChanged,
  onSelectPanel,
  onOpenTasks,
  onOpenAgentDoc,
}: SchedulesViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);
  const [tzSaving, setTzSaving] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const tmr = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(tmr);
  }, []);

  const enabledCount = useMemo(() => schedules.filter((s) => s.enabled).length, [schedules]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return schedules.filter((s) => {
      if (statusFilter === 'enabled' && !s.enabled) return false;
      if (statusFilter === 'disabled' && s.enabled) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.panelName.toLowerCase().includes(q) ||
        s.panel.toLowerCase().includes(q) ||
        s.action.toLowerCase().includes(q) ||
        s.cron.toLowerCase().includes(q) ||
        s.cronLabel.toLowerCase().includes(q)
      );
    });
  }, [schedules, query, statusFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, { panel: string; panelName: string; items: ScheduleItem[] }>();
    for (const s of filtered) {
      let g = map.get(s.panel);
      if (!g) {
        g = { panel: s.panel, panelName: s.panelName, items: [] };
        map.set(s.panel, g);
      }
      g.items.push(s);
    }
    return [...map.values()];
  }, [filtered]);

  const handleToggle = async (s: ScheduleItem, nextEnabled: boolean) => {
    if (s.scriptMissing || !s.cronValid || togglingKey) return;
    setTogglingKey(s.key);
    try {
      await api.updateSchedule(s.panel, s.id, { enabled: nextEnabled });
      onSchedulesChanged();
      toast.success(nextEnabled ? `已开启「${s.name}」` : `已停用「${s.name}」`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换状态失败');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleRunNow = async (s: ScheduleItem) => {
    if (s.scriptMissing || runningKey) return;
    setRunningKey(s.key);
    try {
      const res = await api.runSchedule(s.panel, s.id);
      onSchedulesChanged();
      toast.success(`已触发执行「${s.name}」`);
      if (res.taskId) onOpenTasks(res.taskId, 'running');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '执行失败');
    } finally {
      setRunningKey(null);
    }
  };

  const handleTimezoneChange = async (nextTz: string) => {
    setTzSaving(true);
    try {
      await api.setScheduleTimezone(nextTz);
      onSchedulesChanged();
      toast.success(`调度时区已切换为 ${nextTz}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换时区失败');
    } finally {
      setTzSaving(false);
    }
  };

  const tzSelectOptions = useMemo(() => {
    const exists = TIMEZONE_OPTIONS.some((o) => o.value === timezone);
    return exists ? TIMEZONE_OPTIONS : [{ value: timezone, label: timezone }, ...TIMEZONE_OPTIONS];
  }, [timezone]);

  return (
    <div className="flex-1 overflow-y-auto bg-white px-6 py-7 sm:px-10">
      <div className="sd-view-enter mx-auto flex max-w-[1040px] flex-col gap-7">
        {/* Level-1 Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-[24px] font-bold tracking-tight text-[#111114]">定时任务</h1>
            <p className="text-[13px] text-[#71717A]">
              管理各服务板块声明的周期性任务，随时开关或调整触发频率
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select value={timezone} disabled={tzSaving} onValueChange={handleTimezoneChange}>
              <SelectTrigger className="h-9 w-[200px] border-0 bg-[#F5F5F7] text-xs font-mono text-[#111114] shadow-none hover:bg-[#EFEFF3] cursor-pointer">
                <span className="flex items-center gap-1.5 truncate">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
                  <SelectValue />
                </span>
              </SelectTrigger>
              <SelectContent align="end">
                {tzSelectOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="font-mono text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="relative w-full sm:w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9A9AA6]" />
              <Input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索任务或周期..."
                className="h-9 border-0 bg-[#F5F5F7] pl-8.5 text-xs shadow-none focus-visible:bg-[#EFEFF3]/70"
              />
            </div>
          </div>
        </div>

        {/* Status Tabs (compact, no panel filters, no filler copy) */}
        {schedules.length > 0 && (
          <div className="inline-flex w-fit items-center gap-1 rounded-lg bg-[#F5F5F7] p-1">
            {(
              [
                ['all', `全部 ${schedules.length}`],
                ['enabled', `已启用 ${enabledCount}`],
                ['disabled', `已停用 ${schedules.length - enabledCount}`],
              ] as const
            ).map(([st, lbl]) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'rounded-md px-3 py-1 text-xs transition-colors cursor-pointer',
                  statusFilter === st
                    ? 'bg-white font-medium text-[#111114] sd-shadow-xs'
                    : 'text-[#71717A] hover:text-[#111114]'
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        {/* Flat Markdown-style Panel Sections — ZERO nested trays or bordered card stacks */}
        {schedules.length === 0 ? (
          <div className="flex flex-col items-center gap-3.5 rounded-2xl bg-[#F7F7F9] px-6 py-14 text-center">
            <CalendarClock className="h-6 w-6 text-[#71717A]" strokeWidth={1.6} />
            <div className="flex flex-col gap-1">
              <h2 className="text-[15px] font-semibold text-[#111114]">暂无定时任务</h2>
              <p className="max-w-[420px] text-xs leading-relaxed text-[#71717A]">
                在板块的 <span className="font-mono text-[#111114]">meta.json</span> 中配置{' '}
                <span className="font-mono text-[#111114]">schedules</span> 后会自动热加载到这里
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onOpenAgentDoc}
              className="mt-1 text-xs cursor-pointer"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>查看 AGENT.md</span>
            </Button>
          </div>
        ) : grouped.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#9A9AA6]">没有匹配的定时任务</div>
        ) : (
          <div className="flex flex-col gap-8">
            {grouped.map((group) => {
              const first = group.items[0];
              return (
                <section key={group.panel} className="flex flex-col">
                  {/* Level-2 Panel Heading (Markdown style: Icon + Title) */}
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFEFF3]">
                    <div className="flex items-center gap-2.5">
                      <PanelIcon
                        panelId={group.panel}
                        iconUrl={first.panelIconUrl}
                        iconName={first.panelIconName}
                        iconColor={first.panelIconColor}
                        size="sm"
                      />
                      <h2 className="text-[16px] font-semibold tracking-tight text-[#111114]">
                        {group.panelName}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectPanel(group.panel)}
                      className="inline-flex items-center gap-1 text-xs text-[#71717A] transition-colors hover:text-[#111114] cursor-pointer"
                    >
                      <span>打开面板</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Flat Task Rows */}
                  <div className="divide-y divide-[#F1F1F4]">
                    {group.items.map((s) => {
                      const isRunning = Boolean(s.runningTaskId);
                      const isBusyToggle = togglingKey === s.key;
                      const isBusyRun = runningKey === s.key;

                      return (
                        <div
                          key={s.key}
                          className="group flex flex-wrap items-center justify-between gap-4 py-4 transition-colors"
                        >
                          {/* Task Info */}
                          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="text-[14px] font-medium text-[#111114]">
                                {s.name}
                              </span>

                              {isRunning && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTasks(s.runningTaskId!, 'running')}
                                  className="inline-flex items-center gap-1.5 rounded-md bg-[#FFF3E8] px-2 py-0.5 text-[11px] font-medium text-[#C2410C] cursor-pointer"
                                >
                                  <span className="sd-live-dot h-1.5 w-1.5 rounded-full bg-[#F97316] text-[#F97316]" />
                                  <span>运行中</span>
                                </button>
                              )}

                              {s.scriptMissing && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#DC2626]">
                                  <AlertTriangle className="h-3 w-3" />
                                  <span>脚本缺失</span>
                                </span>
                              )}

                              {!s.cronValid && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#DC2626]">
                                  <AlertTriangle className="h-3 w-3" />
                                  <span>周期无效</span>
                                </span>
                              )}
                            </div>

                            {s.description && (
                              <p className="m-0 text-[12.5px] text-[#71717A]">{s.description}</p>
                            )}

                            {/* Clean metadata line — tonal chips & generous spacing, zero middot/border noise */}
                            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() => setEditing(s)}
                                title="点击调整执行周期"
                                className="inline-flex items-center gap-1.5 rounded-md bg-[#F4F4F6] px-2 py-0.5 text-[#111114] transition-colors hover:bg-[#EAEAEF] cursor-pointer"
                              >
                                <Clock className="h-3 w-3 text-[#71717A]" />
                                <span className="font-medium">{s.cronLabel}</span>
                                <span className="font-mono text-[11px] text-[#71717A]">
                                  {s.cron}
                                </span>
                              </button>

                              <span className="font-mono text-[11.5px] text-[#9A9AA6]">
                                actions/{s.scriptFile || s.action}
                              </span>

                              {s.enabled && s.nextRuns[0] && (
                                <span className="text-[11.5px] text-[#15803D]">
                                  下次 {formatInTz(s.nextRuns[0], timezone)}（{formatCountdown(s.nextRuns[0], nowMs)}）
                                </span>
                              )}

                              {s.lastRunAt && (
                                <button
                                  type="button"
                                  disabled={!s.lastTaskId}
                                  onClick={() =>
                                    s.lastTaskId &&
                                    onOpenTasks(
                                      s.lastTaskId,
                                      s.lastStatus === 'running' ? 'running' : 'all'
                                    )
                                  }
                                  className={cn(
                                    'text-[11.5px] underline-offset-2 transition-colors',
                                    s.lastTaskId && 'hover:underline cursor-pointer',
                                    s.lastStatus === 'success'
                                      ? 'text-[#71717A]'
                                      : s.lastStatus === 'running'
                                        ? 'text-[#C2410C]'
                                        : s.lastStatus === 'skipped'
                                          ? 'text-[#9A9AA6]'
                                          : 'text-[#DC2626]'
                                  )}
                                >
                                  上次
                                  {s.lastStatus === 'success'
                                    ? '成功'
                                    : s.lastStatus === 'running'
                                      ? '运行中'
                                      : s.lastStatus === 'skipped'
                                        ? '已跳过'
                                        : s.lastStatus === 'cancelled'
                                          ? '已中止'
                                          : '失败'}
                                  {s.lastDurationMs !== null ? ` ${formatDuration(s.lastDurationMs)}` : ''}
                                  ，{formatRelativeTime(s.lastRunAt)}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Right Controls — clean shadcn Button + Switch */}
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditing(s)}
                              className="h-8 px-2.5 text-xs text-[#52525B] hover:text-[#111114] cursor-pointer"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              <span>周期</span>
                            </Button>

                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={s.scriptMissing || isRunning || isBusyRun}
                              onClick={() => handleRunNow(s)}
                              className="h-8 px-3 text-xs shadow-none cursor-pointer"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              <span>{isBusyRun ? '启动中' : '立即执行'}</span>
                            </Button>

                            <div className="pl-1">
                              <Switch
                                checked={s.enabled}
                                disabled={s.scriptMissing || !s.cronValid || isBusyToggle}
                                onCheckedChange={(checked) => handleToggle(s, checked)}
                                aria-label={`${s.enabled ? '停用' : '启用'} ${s.name}`}
                                className="data-[state=checked]:bg-[#16A34A] cursor-pointer"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      <ScheduleEditDialog
        schedule={editing}
        timezone={timezone}
        onClose={() => setEditing(null)}
        onSaved={onSchedulesChanged}
      />
    </div>
  );
}
