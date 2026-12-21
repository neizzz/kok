export type ScheduleType = 'once' | 'cron';
export type ScheduleStatus = 'active' | 'paused' | 'completed';

export interface Schedule {
  id: string;
  blueprint_id: string;
  blueprint_name: string;
  title?: string | null;
  inputs: Record<string, unknown>;
  schedule_type: ScheduleType;
  run_at?: string | null;
  cron_expr?: string | null;
  timezone: string;
  status: ScheduleStatus;
  next_run_at?: string | null;
  last_run_at?: string | null;
  last_job_id?: string | null;
  run_count: number;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScheduleCreateInput {
  blueprint_id: string;
  title?: string;
  inputs: Record<string, unknown>;
  schedule_type: ScheduleType;
  run_at?: string | null;
  cron_expr?: string | null;
  timezone?: string;
}

export const CRON_PRESETS: ReadonlyArray<{ label: string; expr: string }> = [
  { label: '매일 오전 9시', expr: '0 9 * * *' },
  { label: '평일 오전 9시', expr: '0 9 * * 1-5' },
  { label: '매주 월요일 오전 9시', expr: '0 9 * * 1' },
  { label: '매시간 정각', expr: '0 * * * *' },
];

export function formatDefaultScheduleDateTime(now: Date): string {
  const d = new Date(now.getTime() + 60 * 60 * 1000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function buildOnceScheduleInput(params: {
  blueprintId: string;
  title: string;
  inputs: Record<string, unknown>;
  runAtLocal: string;
  timezone: string;
}): ScheduleCreateInput {
  const parsed = new Date(params.runAtLocal);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('유효한 예약 날짜와 시간을 선택해주세요.');
  }
  return {
    blueprint_id: params.blueprintId,
    title: params.title.trim() || undefined,
    inputs: params.inputs,
    schedule_type: 'once',
    run_at: parsed.toISOString(),
    timezone: params.timezone,
  };
}

export function buildCronScheduleInput(params: {
  blueprintId: string;
  title: string;
  inputs: Record<string, unknown>;
  cronExpr: string;
  timezone: string;
}): ScheduleCreateInput {
  const trimmedCron = params.cronExpr.trim();
  if (!trimmedCron) {
    throw new Error('Cron 표현식을 입력해주세요.');
  }
  return {
    blueprint_id: params.blueprintId,
    title: params.title.trim() || undefined,
    inputs: params.inputs,
    schedule_type: 'cron',
    cron_expr: trimmedCron,
    timezone: params.timezone,
  };
}
