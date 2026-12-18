import { ConflictError, ValidationError } from '../errors.js';

export type ScheduleType = 'once' | 'cron';
export type ScheduleStatus = 'active' | 'paused' | 'completed';

export const DEFAULT_SCHEDULE_TIMEZONE = 'Asia/Seoul';

export interface ScheduleProps {
  id: string;
  blueprintId: string;
  blueprintName: string;
  title: string | null;
  inputs: Record<string, unknown>;
  scheduleType: ScheduleType;
  runAt: Date | null;
  cronExpr: string | null;
  timezone: string;
  status: ScheduleStatus;
  nextRunAt: Date | null;
  lastRunAt: Date | null;
  lastJobId: string | null;
  runCount: number;
  lastError: string | null;
  lockedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ScheduleUpdatePatch {
  title?: string | null;
  inputs?: Record<string, unknown>;
  scheduleType?: ScheduleType;
  runAt?: Date | null;
  cronExpr?: string | null;
  timezone?: string;
}

export class Schedule {
  private readonly props: ScheduleProps;

  constructor(props: ScheduleProps) {
    this.props = {
      ...props,
      timezone: props.timezone.trim() || DEFAULT_SCHEDULE_TIMEZONE,
      cronExpr: props.cronExpr ? props.cronExpr.trim() : null,
      title: props.title && props.title.trim() ? props.title.trim() : null,
    };
  }

  static create(params: {
    id: string;
    blueprintId: string;
    blueprintName: string;
    title: string | null;
    inputs: Record<string, unknown>;
    scheduleType: ScheduleType;
    runAt: Date | null;
    cronExpr: string | null;
    timezone: string;
    nextRunAt: Date;
    now: Date;
  }): Schedule {
    if (params.scheduleType === 'once') {
      if (!params.runAt || Number.isNaN(params.runAt.getTime())) {
        throw new ValidationError('1회 예약에는 유효한 실행 시각(run_at)이 필요합니다.');
      }
      if (params.runAt.getTime() <= params.now.getTime()) {
        throw new ValidationError('예약 실행 시각은 현재 시각 이후여야 합니다.');
      }
    } else {
      if (!params.cronExpr || !params.cronExpr.trim()) {
        throw new ValidationError('반복 예약에는 Cron 표현식(cron_expr)이 필요합니다.');
      }
    }

    return new Schedule({
      id: params.id,
      blueprintId: params.blueprintId,
      blueprintName: params.blueprintName,
      title: params.title,
      inputs: params.inputs,
      scheduleType: params.scheduleType,
      runAt: params.scheduleType === 'once' ? params.runAt : null,
      cronExpr: params.scheduleType === 'cron' ? params.cronExpr : null,
      timezone: params.timezone || DEFAULT_SCHEDULE_TIMEZONE,
      status: 'active',
      nextRunAt: params.nextRunAt,
      lastRunAt: null,
      lastJobId: null,
      runCount: 0,
      lastError: null,
      lockedUntil: null,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  get id(): string {
    return this.props.id;
  }
  get blueprintId(): string {
    return this.props.blueprintId;
  }
  get blueprintName(): string {
    return this.props.blueprintName;
  }
  get title(): string | null {
    return this.props.title;
  }
  get inputs(): Record<string, unknown> {
    return this.props.inputs;
  }
  get scheduleType(): ScheduleType {
    return this.props.scheduleType;
  }
  get runAt(): Date | null {
    return this.props.runAt;
  }
  get cronExpr(): string | null {
    return this.props.cronExpr;
  }
  get timezone(): string {
    return this.props.timezone;
  }
  get status(): ScheduleStatus {
    return this.props.status;
  }
  get nextRunAt(): Date | null {
    return this.props.nextRunAt;
  }
  get lastRunAt(): Date | null {
    return this.props.lastRunAt;
  }
  get lastJobId(): string | null {
    return this.props.lastJobId;
  }
  get runCount(): number {
    return this.props.runCount;
  }
  get lastError(): string | null {
    return this.props.lastError;
  }
  get lockedUntil(): Date | null {
    return this.props.lockedUntil;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toProps(): ScheduleProps {
    return { ...this.props };
  }

  pause(now: Date): Schedule {
    if (this.props.status === 'completed') {
      throw new ConflictError('이미 완료된 예약은 일시정지할 수 없습니다.');
    }
    return new Schedule({
      ...this.props,
      status: 'paused',
      lockedUntil: null,
      updatedAt: now,
    });
  }

  resume(nextRunAt: Date, now: Date): Schedule {
    if (this.props.status === 'completed') {
      throw new ConflictError('이미 완료된 예약은 재개할 수 없습니다.');
    }
    if (this.props.scheduleType === 'once' && nextRunAt.getTime() <= now.getTime()) {
      throw new ValidationError('예약 시각이 이미 지나 재개할 수 없습니다. 실행 시각을 수정해주세요.');
    }
    return new Schedule({
      ...this.props,
      status: 'active',
      nextRunAt,
      lockedUntil: null,
      updatedAt: now,
    });
  }

  withUpdates(patch: ScheduleUpdatePatch, nextRunAt: Date | null, now: Date): Schedule {
    const nextType = patch.scheduleType ?? this.props.scheduleType;
    const nextRunAtField =
      nextType === 'once'
        ? patch.runAt !== undefined
          ? patch.runAt
          : this.props.runAt
        : null;
    const nextCronExpr =
      nextType === 'cron'
        ? patch.cronExpr !== undefined
          ? patch.cronExpr
          : this.props.cronExpr
        : null;
    const nextTimezone = patch.timezone ?? this.props.timezone;

    if (nextType === 'once' && (!nextRunAtField || Number.isNaN(nextRunAtField.getTime()))) {
      throw new ValidationError('1회 예약에는 유효한 실행 시각(run_at)이 필요합니다.');
    }
    if (nextType === 'cron' && (!nextCronExpr || !nextCronExpr.trim())) {
      throw new ValidationError('반복 예약에는 Cron 표현식(cron_expr)이 필요합니다.');
    }

    const nextStatus: ScheduleStatus =
      this.props.status === 'completed' && nextRunAt && nextRunAt.getTime() > now.getTime()
        ? 'active'
        : this.props.status;

    return new Schedule({
      ...this.props,
      title: patch.title !== undefined ? patch.title : this.props.title,
      inputs: patch.inputs !== undefined ? patch.inputs : this.props.inputs,
      scheduleType: nextType,
      runAt: nextRunAtField,
      cronExpr: nextCronExpr,
      timezone: nextTimezone,
      status: nextStatus,
      nextRunAt: nextStatus === 'completed' ? null : nextRunAt,
      lockedUntil: null,
      updatedAt: now,
    });
  }

  markTriggered(params: {
    jobId: string | null;
    now: Date;
    nextRunAt: Date | null;
    error?: string | null;
  }): Schedule {
    const isOnce = this.props.scheduleType === 'once';
    return new Schedule({
      ...this.props,
      status: isOnce ? 'completed' : this.props.status,
      nextRunAt: isOnce ? null : params.nextRunAt,
      lastRunAt: params.now,
      lastJobId: params.jobId ?? this.props.lastJobId,
      runCount: this.props.runCount + 1,
      lastError: params.error ?? null,
      lockedUntil: null,
      updatedAt: params.now,
    });
  }
}
