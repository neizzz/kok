import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/domain/errors.js';
import { CronScheduleCalculator } from '../../src/infrastructure/scheduler/CronScheduleCalculator.js';

describe('CronScheduleCalculator (5-field cron + IANA timezone)', () => {
  const calc = new CronScheduleCalculator();

  it('computes next daily 09:00 KST (Asia/Seoul) as UTC midnight', () => {
    // 2026-12-15 08:30 KST = 2026-12-14 23:30 UTC
    const after = new Date('2026-12-14T23:30:00.000Z');
    const next = calc.nextOccurrence('0 9 * * *', 'Asia/Seoul', after);
    // 2026-12-15 09:00 KST = 2026-12-15 00:00 UTC
    expect(next.toISOString()).toBe('2026-12-15T00:00:00.000Z');
  });

  it('advances to next weekday for Monday-Friday cron (1-5)', () => {
    // 2026-12-18 (Friday) 10:00 UTC -> next Mon 2026-12-21 09:00 UTC
    const after = new Date('2026-12-18T10:00:00.000Z');
    const next = calc.nextOccurrence('0 9 * * 1-5', 'UTC', after);
    expect(next.toISOString()).toBe('2026-12-21T09:00:00.000Z');
  });

  it('supports step intervals (*/15) and Sunday as 7', () => {
    const after = new Date('2026-12-15T10:07:00.000Z');
    expect(calc.nextOccurrence('*/15 * * * *', 'UTC', after).toISOString()).toBe(
      '2026-12-15T10:15:00.000Z',
    );

    // 2026-12-19 is Saturday -> next Sunday is 2026-12-20
    const sat = new Date('2026-12-19T12:00:00.000Z');
    expect(calc.nextOccurrence('30 8 * * 7', 'UTC', sat).toISOString()).toBe(
      '2026-12-20T08:30:00.000Z',
    );
  });

  it('rejects invalid cron expressions and invalid timezones', () => {
    expect(() => calc.validate('0 9 * *', 'Asia/Seoul')).toThrow(ValidationError);
    expect(() => calc.validate('99 9 * * *', 'Asia/Seoul')).toThrow(ValidationError);
    expect(() => calc.validate('0 9 * * *', 'Mars/Olympus')).toThrow(ValidationError);
  });
});
