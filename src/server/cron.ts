export interface ParsedCron {
  raw: string;
  minute: Set<number>;
  hour: Set<number>;
  dayOfMonth: Set<number>;
  month: Set<number>;
  dayOfWeek: Set<number>;
  domWildcard: boolean;
  dowWildcard: boolean;
}

export interface ZonedDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  minuteKey: string; // YYYY-MM-DD HH:mm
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

export function isValidTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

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

export function getZonedParts(date: Date, timeZone: string): ZonedDateParts {
  const parts = getFormatter(timeZone).formatToParts(date);
  let year = 0;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let dayOfWeek = 0;
  let yStr = '0000';
  let mStr = '01';
  let dStr = '01';
  let hStr = '00';
  let minStr = '00';

  for (const p of parts) {
    if (p.type === 'year') {
      yStr = p.value;
      year = Number(p.value);
    } else if (p.type === 'month') {
      mStr = p.value;
      month = Number(p.value);
    } else if (p.type === 'day') {
      dStr = p.value;
      day = Number(p.value);
    } else if (p.type === 'hour') {
      const h = Number(p.value) % 24;
      hStr = String(h).padStart(2, '0');
      hour = h;
    } else if (p.type === 'minute') {
      minStr = p.value;
      minute = Number(p.value);
    } else if (p.type === 'weekday') {
      dayOfWeek = WEEKDAY_MAP[p.value] ?? 0;
    }
  }

  return {
    year,
    month,
    day,
    hour,
    minute,
    dayOfWeek,
    minuteKey: `${yStr}-${mStr}-${dStr} ${hStr}:${minStr}`,
  };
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

  const segments = trimmed.split(',');
  for (const seg of segments) {
    if (!seg) throw new Error(`${label}字段格式错误: "${field}"`);
    const stepParts = seg.split('/');
    if (stepParts.length > 2) throw new Error(`${label}字段步长格式错误: "${seg}"`);

    const rangePart = stepParts[0];
    const step = stepParts.length === 2 ? Number(stepParts[1]) : 1;
    if (!Number.isInteger(step) || step <= 0) {
      throw new Error(`${label}步长必须为正整数: "${seg}"`);
    }

    let start: number;
    let end: number;

    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2 || bounds[0] === '' || bounds[1] === '') {
        throw new Error(`${label}范围格式错误: "${seg}"`);
      }
      start = Number(bounds[0]);
      end = Number(bounds[1]);
      if (!Number.isInteger(start) || !Number.isInteger(end)) {
        throw new Error(`${label}范围必须为整数: "${seg}"`);
      }
    } else {
      start = Number(rangePart);
      if (!Number.isInteger(start)) {
        throw new Error(`${label}值必须为整数: "${seg}"`);
      }
      end = stepParts.length === 2 ? max : start;
    }

    const maxAllowed = normalizeSevenToZero ? 7 : max;
    if (start < min || end > maxAllowed || start > end) {
      throw new Error(`${label}数值超出范围 (${min}-${maxAllowed}): "${seg}"`);
    }

    for (let v = start; v <= end; v += step) {
      const normalized = normalizeSevenToZero && v === 7 ? 0 : v;
      set.add(normalized);
    }
  }

  if (set.size === 0) throw new Error(`${label}字段未匹配任何有效值`);
  return { set, isWildcard };
}

export function parseCron(expr: string): ParsedCron {
  const raw = String(expr || '').trim().replace(/\s+/g, ' ');
  const tokens = raw.split(' ');
  if (tokens.length !== 5) {
    throw new Error('Cron 表达式必须包含 5 个字段（分 时 日 月 周），例如 "0 3 * * *"');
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

export function matchesCronParts(parsed: ParsedCron, parts: ZonedDateParts): boolean {
  if (!parsed.minute.has(parts.minute)) return false;
  if (!parsed.hour.has(parts.hour)) return false;
  if (!parsed.month.has(parts.month)) return false;

  const domMatch = parsed.dayOfMonth.has(parts.day);
  const dowMatch = parsed.dayOfWeek.has(parts.dayOfWeek);

  if (!parsed.domWildcard && !parsed.dowWildcard) {
    return domMatch || dowMatch;
  }
  if (!parsed.domWildcard) return domMatch;
  if (!parsed.dowWildcard) return dowMatch;
  return true;
}

export function matchesCron(parsed: ParsedCron, date: Date, timeZone: string): boolean {
  return matchesCronParts(parsed, getZonedParts(date, timeZone));
}

export function getNextRunDates(
  expr: string,
  count = 3,
  from = new Date(),
  timeZone = 'Asia/Shanghai'
): Date[] {
  const parsed = parseCron(expr);
  const results: Date[] = [];

  // Start at the next whole minute
  let cursorMs = Math.floor(from.getTime() / 60000) * 60000 + 60000;
  // Cap search horizon at 2 years to handle leap-day / rare dates safely
  const limitMs = cursorMs + 366 * 2 * 24 * 60 * 60 * 1000;
  let guard = 0;

  while (results.length < count && cursorMs <= limitMs && guard < 120000) {
    guard++;
    const d = new Date(cursorMs);
    const p = getZonedParts(d, timeZone);

    if (!parsed.month.has(p.month)) {
      // Jump roughly a day forward when month doesn't match (fast skip)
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
      results.push(d);
    }
    cursorMs += 60000;
  }

  return results;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function describeCronZh(expr: string): string {
  const raw = String(expr || '').trim().replace(/\s+/g, ' ');
  const [m, h, dom, mon, dow] = raw.split(' ');
  if (!dow) return raw;

  const isInt = (s: string) => /^\d+$/.test(s);

  // Every minute
  if (m === '*' && h === '*' && dom === '*' && mon === '*' && dow === '*') {
    return '每分钟执行';
  }
  // Every N minutes
  if (/^\*\/(\d+)$/.test(m) && h === '*' && dom === '*' && mon === '*' && dow === '*') {
    return `每 ${m.slice(2)} 分钟`;
  }
  // Every N hours
  if (isInt(m) && /^\*\/(\d+)$/.test(h) && dom === '*' && mon === '*' && dow === '*') {
    return `每 ${h.slice(2)} 小时 (:${pad2(Number(m))})`;
  }
  // Hourly
  if (isInt(m) && h === '*' && dom === '*' && mon === '*' && dow === '*') {
    return `每小时第 ${pad2(Number(m))} 分`;
  }
  // Daily
  if (isInt(m) && isInt(h) && dom === '*' && mon === '*' && dow === '*') {
    return `每天 ${pad2(Number(h))}:${pad2(Number(m))}`;
  }
  // Weekly
  if (isInt(m) && isInt(h) && dom === '*' && mon === '*' && dow !== '*') {
    try {
      const parsed = parseCron(raw);
      const days = [...parsed.dayOfWeek]
        .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
        .map((d) => WEEKDAY_ZH[d])
        .join('、');
      return `每${days} ${pad2(Number(h))}:${pad2(Number(m))}`;
    } catch {
      return raw;
    }
  }
  // Monthly
  if (isInt(m) && isInt(h) && dom !== '*' && mon === '*' && dow === '*') {
    return `每月 ${dom} 日 ${pad2(Number(h))}:${pad2(Number(m))}`;
  }
  return `Cron: ${raw}`;
}
