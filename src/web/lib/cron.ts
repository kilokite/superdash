interface ParsedCron {
  raw: string;
  minute: Set<number>;
  hour: Set<number>;
  dayOfMonth: Set<number>;
  month: Set<number>;
  dayOfWeek: Set<number>;
  domWildcard: boolean;
  dowWildcard: boolean;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

function getZonedParts(date: Date, timeZone: string) {
  const parts = getFormatter(timeZone).formatToParts(date);
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let dayOfWeek = 0;

  for (const p of parts) {
    if (p.type === 'month') month = Number(p.value);
    else if (p.type === 'day') day = Number(p.value);
    else if (p.type === 'hour') hour = Number(p.value) % 24;
    else if (p.type === 'minute') minute = Number(p.value);
    else if (p.type === 'weekday') dayOfWeek = WEEKDAY_MAP[p.value] ?? 0;
  }

  return { month, day, hour, minute, dayOfWeek };
}

function parseField(
  field: string,
  min: number,
  max: number,
  label: string,
  normalizeSevenToZero = false
): { set: Set<number>; isWildcard: boolean } {
  const trimmed = field.trim();
  if (!trimmed) throw new Error(`${label}字段不能为空`);

  const set = new Set<number>();
  const isWildcard = trimmed === '*';

  for (const seg of trimmed.split(',')) {
    if (!seg) throw new Error(`${label}字段格式错误`);
    const stepParts = seg.split('/');
    if (stepParts.length > 2) throw new Error(`${label}步长格式错误`);

    const rangePart = stepParts[0];
    const step = stepParts.length === 2 ? Number(stepParts[1]) : 1;
    if (!Number.isInteger(step) || step <= 0) {
      throw new Error(`${label}步长必须为正整数`);
    }

    let start: number;
    let end: number;
    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2 || bounds[0] === '' || bounds[1] === '') {
        throw new Error(`${label}范围格式错误`);
      }
      start = Number(bounds[0]);
      end = Number(bounds[1]);
      if (!Number.isInteger(start) || !Number.isInteger(end)) {
        throw new Error(`${label}范围必须为整数`);
      }
    } else {
      start = Number(rangePart);
      if (!Number.isInteger(start)) throw new Error(`${label}必须为整数`);
      end = stepParts.length === 2 ? max : start;
    }

    const maxAllowed = normalizeSevenToZero ? 7 : max;
    if (start < min || end > maxAllowed || start > end) {
      throw new Error(`${label}超出有效范围 (${min}-${maxAllowed})`);
    }

    for (let v = start; v <= end; v += step) {
      set.add(normalizeSevenToZero && v === 7 ? 0 : v);
    }
  }

  if (set.size === 0) throw new Error(`${label}未匹配有效值`);
  return { set, isWildcard };
}

function parseCron(expr: string): ParsedCron {
  const raw = String(expr || '').trim().replace(/\s+/g, ' ');
  const tokens = raw.split(' ');
  if (tokens.length !== 5) {
    throw new Error('Cron 表达式需为 5 段（分 时 日 月 周），例如 0 3 * * *');
  }

  const minRes = parseField(tokens[0], 0, 59, '分钟');
  const hourRes = parseField(tokens[1], 0, 23, '小时');
  const domRes = parseField(tokens[2], 1, 31, '日期');
  const monthRes = parseField(tokens[3], 1, 12, '月份');
  const dowRes = parseField(tokens[4], 0, 6, '星期', true);

  return {
    raw,
    minute: minRes.set,
    hour: hourRes.set,
    dayOfMonth: domRes.set,
    month: monthRes.set,
    dayOfWeek: dowRes.set,
    domWildcard: domRes.isWildcard,
    dowWildcard: dowRes.isWildcard,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function describeCronZh(raw: string, parsed: ParsedCron): string {
  const [m, h, dom, mon, dow] = raw.split(' ');
  const isInt = (s: string) => /^\d+$/.test(s);

  if (m === '*' && h === '*' && dom === '*' && mon === '*' && dow === '*') return '每分钟执行';
  if (/^\*\/(\d+)$/.test(m) && h === '*' && dom === '*' && mon === '*' && dow === '*') {
    return `每 ${m.slice(2)} 分钟`;
  }
  if (isInt(m) && /^\*\/(\d+)$/.test(h) && dom === '*' && mon === '*' && dow === '*') {
    return `每 ${h.slice(2)} 小时 (:${pad2(Number(m))})`;
  }
  if (isInt(m) && h === '*' && dom === '*' && mon === '*' && dow === '*') {
    return `每小时第 ${pad2(Number(m))} 分`;
  }
  if (isInt(m) && isInt(h) && dom === '*' && mon === '*' && dow === '*') {
    return `每天 ${pad2(Number(h))}:${pad2(Number(m))}`;
  }
  if (isInt(m) && isInt(h) && dom === '*' && mon === '*' && dow !== '*') {
    const days = [...parsed.dayOfWeek]
      .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
      .map((d) => WEEKDAY_ZH[d])
      .join('、');
    return `每${days} ${pad2(Number(h))}:${pad2(Number(m))}`;
  }
  if (isInt(m) && isInt(h) && dom !== '*' && mon === '*' && dow === '*') {
    return `每月 ${dom} 日 ${pad2(Number(h))}:${pad2(Number(m))}`;
  }
  return `Cron ${raw}`;
}

export interface SyncCronPreview {
  valid: boolean;
  label?: string;
  nextRuns: string[];
  error?: string;
}

export function previewCronSync(expr: string, timeZone: string, count = 3): SyncCronPreview {
  try {
    const parsed = parseCron(expr);
    const nextRuns: string[] = [];
    let cursorMs = Math.floor(Date.now() / 60000) * 60000 + 60000;
    const limitMs = cursorMs + 366 * 2 * 24 * 60 * 60 * 1000;
    let guard = 0;

    while (nextRuns.length < count && cursorMs <= limitMs && guard < 120000) {
      guard++;
      const d = new Date(cursorMs);
      const p = getZonedParts(d, timeZone);

      if (!parsed.month.has(p.month)) {
        cursorMs += (24 - p.hour) * 60 * 60 * 1000 - p.minute * 60 * 1000;
        continue;
      }

      const domOk = parsed.dayOfMonth.has(p.day);
      const dowOk = parsed.dayOfWeek.has(p.dayOfWeek);
      const dayOk =
        !parsed.domWildcard && !parsed.dowWildcard
          ? domOk || dowOk
          : !parsed.domWildcard
            ? domOk
            : !parsed.dowWildcard
              ? dowOk
              : true;

      if (!dayOk) {
        cursorMs += (24 - p.hour) * 60 * 60 * 1000 - p.minute * 60 * 1000;
        continue;
      }

      if (!parsed.hour.has(p.hour)) {
        cursorMs += (60 - p.minute) * 60 * 1000;
        continue;
      }

      if (parsed.minute.has(p.minute)) {
        nextRuns.push(d.toISOString());
      }
      cursorMs += 60000;
    }

    return {
      valid: true,
      label: describeCronZh(parsed.raw, parsed),
      nextRuns,
    };
  } catch (err) {
    return {
      valid: false,
      nextRuns: [],
      error: err instanceof Error ? err.message : 'Cron 表达式无效',
    };
  }
}
