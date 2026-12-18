import type { CronCalculator } from '../../application/ports/scheduler.js';
import { ValidationError } from '../../domain/errors.js';

interface ParsedCron {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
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

function parseField(
  raw: string,
  min: number,
  max: number,
  fieldName: string,
  allowSevenAsZero = false,
): Set<number> {
  const result = new Set<number>();
  const parts = raw.split(',');

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) {
      throw new ValidationError(`Cron ${fieldName} 필드가 비어 있습니다: '${raw}'`);
    }

    const [rangePart, stepPart, ...extra] = trimmed.split('/');
    if (extra.length > 0 || !rangePart) {
      throw new ValidationError(`잘못된 Cron ${fieldName} 표현식입니다: '${trimmed}'`);
    }

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) {
        throw new ValidationError(`잘못된 Cron step 값입니다: '${trimmed}'`);
      }
      step = Number(stepPart);
      if (step < 1) {
        throw new ValidationError(`Cron step 값은 1 이상이어야 합니다: '${trimmed}'`);
      }
    }

    let start: number;
    let end: number;

    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const [sStr, eStr, ...rest] = rangePart.split('-');
      if (rest.length > 0 || !sStr || !eStr || !/^\d+$/.test(sStr) || !/^\d+$/.test(eStr)) {
        throw new ValidationError(`잘못된 Cron 범위입니다: '${trimmed}'`);
      }
      start = Number(sStr);
      end = Number(eStr);
      const effectiveMax = allowSevenAsZero ? 7 : max;
      if (start < min || end > effectiveMax || start > end) {
        throw new ValidationError(
          `Cron ${fieldName} 범위(${min}-${effectiveMax})를 벗어났습니다: '${trimmed}'`,
        );
      }
    } else {
      if (!/^\d+$/.test(rangePart)) {
        throw new ValidationError(`잘못된 Cron 숫자입니다: '${trimmed}'`);
      }
      const val = Number(rangePart);
      const effectiveMax = allowSevenAsZero ? 7 : max;
      if (val < min || val > effectiveMax) {
        throw new ValidationError(
          `Cron ${fieldName} 범위(${min}-${effectiveMax})를 벗어났습니다: '${trimmed}'`,
        );
      }
      start = val;
      end = stepPart !== undefined ? effectiveMax : val;
    }

    for (let v = start; v <= end; v += step) {
      result.add(allowSevenAsZero && v === 7 ? 0 : v);
    }
  }

  if (result.size === 0) {
    throw new ValidationError(`Cron ${fieldName} 필드에 일치하는 값이 없습니다.`);
  }
  return result;
}

function parseCronExpr(cronExpr: string): ParsedCron {
  const fields = cronExpr.trim().split(/\s+/);
  if (fields.length !== 5) {
    throw new ValidationError(
      'Cron 표현식은 5개 필드(분 시 일 월 요일) 형식이어야 합니다. 예: "0 9 * * 1-5"',
    );
  }

  const [minF, hourF, domF, monthF, dowF] = fields as [string, string, string, string, string];

  return {
    minutes: parseField(minF, 0, 59, '분(minute)'),
    hours: parseField(hourF, 0, 23, '시(hour)'),
    daysOfMonth: parseField(domF, 1, 31, '일(day-of-month)'),
    months: parseField(monthF, 1, 12, '월(month)'),
    daysOfWeek: parseField(dowF, 0, 6, '요일(day-of-week)', true),
    domWildcard: domF === '*',
    dowWildcard: dowF === '*',
  };
}

function getFormatter(timezone: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    });
  } catch {
    throw new ValidationError(`지원하지 않는 타임존입니다: '${timezone}'`);
  }
}

interface LocalDateParts {
  month: number;
  day: number;
  hour: number;
  minute: number;
  dayOfWeek: number;
}

function extractParts(formatter: Intl.DateTimeFormat, date: Date): LocalDateParts {
  const parts = formatter.formatToParts(date);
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

function matchesDay(cron: ParsedCron, parts: LocalDateParts): boolean {
  const domMatch = cron.daysOfMonth.has(parts.day);
  const dowMatch = cron.daysOfWeek.has(parts.dayOfWeek);
  if (!cron.domWildcard && !cron.dowWildcard) {
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

const MINUTE_MS = 60_000;
const FOUR_YEARS_MS = (365 * 4 + 2) * 24 * 60 * MINUTE_MS;

export class CronScheduleCalculator implements CronCalculator {
  validate(cronExpr: string, timezone: string): void {
    parseCronExpr(cronExpr);
    getFormatter(timezone);
  }

  nextOccurrence(cronExpr: string, timezone: string, after: Date): Date {
    const cron = parseCronExpr(cronExpr);
    const formatter = getFormatter(timezone);

    let cursorMs = Math.floor(after.getTime() / MINUTE_MS) * MINUTE_MS + MINUTE_MS;
    const limitMs = after.getTime() + FOUR_YEARS_MS;

    while (cursorMs <= limitMs) {
      const candidate = new Date(cursorMs);
      const parts = extractParts(formatter, candidate);

      if (!cron.months.has(parts.month)) {
        // Jump ahead safely by 12 hours (DST-safe) until target month is entered
        const minutesToNextHour = 60 - parts.minute;
        cursorMs += (minutesToNextHour === 60 ? 60 : minutesToNextHour) * MINUTE_MS;
        if (parts.hour < 12) {
          cursorMs += 11 * 60 * MINUTE_MS;
        }
        continue;
      }

      if (!matchesDay(cron, parts)) {
        const minutesToNextHour = parts.minute === 0 ? 60 : 60 - parts.minute;
        cursorMs += minutesToNextHour * MINUTE_MS;
        continue;
      }

      if (!cron.hours.has(parts.hour)) {
        const minutesToNextHour = parts.minute === 0 ? 60 : 60 - parts.minute;
        cursorMs += minutesToNextHour * MINUTE_MS;
        continue;
      }

      if (!cron.minutes.has(parts.minute)) {
        cursorMs += MINUTE_MS;
        continue;
      }

      return candidate;
    }

    throw new ValidationError(
      `향후 4년 내에 일치하는 실행 시각이 없는 Cron 표현식입니다: '${cronExpr}'`,
    );
  }
}
