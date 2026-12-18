import type { Job } from '../../domain/entities/job.js';
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  Schedule,
  type ScheduleStatus,
  type ScheduleType,
  type ScheduleUpdatePatch,
} from '../../domain/entities/schedule.js';
import { NotFoundError, ValidationError } from '../../domain/errors.js';
import type { BlueprintRepository, ScheduleRepository } from '../ports/repositories.js';
import type { CronCalculator } from '../ports/scheduler.js';
import type { Clock, IdGenerator } from '../ports/system.js';
import type { JobExecutionUseCases } from './jobs.js';
import type { SettingsUseCases } from './settings.js';

export interface CreateScheduleInput {
  blueprintId: string;
  title?: string | null;
  inputs: Record<string, unknown>;
  scheduleType: ScheduleType;
  runAt?: Date | null;
  cronExpr?: string | null;
  timezone?: string | null;
}

export interface RunDueSchedulesResult {
  triggeredCount: number;
  jobIds: string[];
}

export class ScheduleUseCases {
  constructor(
    private readonly scheduleRepo: ScheduleRepository,
    private readonly blueprintRepo: BlueprintRepository,
    private readonly cronCalculator: CronCalculator,
    private readonly jobExecution: JobExecutionUseCases,
    private readonly settingsUseCases: SettingsUseCases,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
  ) {}

  async listSchedules(params: {
    status?: ScheduleStatus;
    blueprintId?: string;
    limit?: number;
  }): Promise<Schedule[]> {
    return this.scheduleRepo.list({
      status: params.status,
      blueprintId: params.blueprintId,
      limit: params.limit ?? 200,
    });
  }

  async getSchedule(scheduleId: string): Promise<Schedule> {
    const schedule = await this.scheduleRepo.findById(scheduleId);
    if (!schedule) {
      throw new NotFoundError(`Schedule '${scheduleId}' not found`);
    }
    return schedule;
  }

  async createSchedule(input: CreateScheduleInput): Promise<Schedule> {
    const blueprint = await this.blueprintRepo.findById(input.blueprintId);
    if (!blueprint) {
      throw new NotFoundError(`Blueprint '${input.blueprintId}' not found`);
    }

    const now = this.clock.now();
    const timezone = input.timezone?.trim() || DEFAULT_SCHEDULE_TIMEZONE;
    const nextRunAt = this.computeNextRunAt({
      scheduleType: input.scheduleType,
      runAt: input.runAt ?? null,
      cronExpr: input.cronExpr ?? null,
      timezone,
      now,
    });

    const schedule = Schedule.create({
      id: this.idGen.nextId(),
      blueprintId: blueprint.id,
      blueprintName: blueprint.name,
      title: input.title ?? null,
      inputs: input.inputs,
      scheduleType: input.scheduleType,
      runAt: input.runAt ?? null,
      cronExpr: input.cronExpr ?? null,
      timezone,
      nextRunAt,
      now,
    });

    await this.scheduleRepo.insert(schedule);
    return schedule;
  }

  async updateSchedule(scheduleId: string, patch: ScheduleUpdatePatch): Promise<Schedule> {
    const existing = await this.getSchedule(scheduleId);
    const now = this.clock.now();

    const nextType = patch.scheduleType ?? existing.scheduleType;
    const nextRunAtField =
      nextType === 'once'
        ? patch.runAt !== undefined
          ? patch.runAt
          : existing.runAt
        : null;
    const nextCronExpr =
      nextType === 'cron'
        ? patch.cronExpr !== undefined
          ? patch.cronExpr
          : existing.cronExpr
        : null;
    const nextTimezone = patch.timezone?.trim() || existing.timezone;

    const nextRunAt = this.computeNextRunAt({
      scheduleType: nextType,
      runAt: nextRunAtField,
      cronExpr: nextCronExpr,
      timezone: nextTimezone,
      now,
    });

    const updated = existing.withUpdates(
      {
        ...patch,
        timezone: nextTimezone,
      },
      nextRunAt,
      now,
    );

    await this.scheduleRepo.update(updated);
    return updated;
  }

  async pauseSchedule(scheduleId: string): Promise<Schedule> {
    const existing = await this.getSchedule(scheduleId);
    const paused = existing.pause(this.clock.now());
    await this.scheduleRepo.update(paused);
    return paused;
  }

  async resumeSchedule(scheduleId: string): Promise<Schedule> {
    const existing = await this.getSchedule(scheduleId);
    const now = this.clock.now();
    const nextRunAt = this.computeNextRunAt({
      scheduleType: existing.scheduleType,
      runAt: existing.runAt,
      cronExpr: existing.cronExpr,
      timezone: existing.timezone,
      now,
    });
    const resumed = existing.resume(nextRunAt, now);
    await this.scheduleRepo.update(resumed);
    return resumed;
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    const deleted = await this.scheduleRepo.delete(scheduleId);
    if (!deleted) {
      throw new NotFoundError(`Schedule '${scheduleId}' not found`);
    }
  }

  async runNow(scheduleId: string): Promise<Job> {
    const schedule = await this.getSchedule(scheduleId);
    const settings = await this.settingsUseCases.getRuntimeSettings();
    const job = await this.jobExecution.startJob({
      blueprintId: schedule.blueprintId,
      title: schedule.title,
      inputs: schedule.inputs,
      settings,
    });

    const now = this.clock.now();
    const nextRunAt =
      schedule.scheduleType === 'cron' && schedule.cronExpr
        ? this.cronCalculator.nextOccurrence(schedule.cronExpr, schedule.timezone, now)
        : schedule.nextRunAt;

    const updated = schedule.markTriggered({
      jobId: job.id,
      now,
      nextRunAt,
      error: job.errorMessage,
    });
    await this.scheduleRepo.update(updated);
    return job;
  }

  private computeNextRunAt(params: {
    scheduleType: ScheduleType;
    runAt: Date | null;
    cronExpr: string | null;
    timezone: string;
    now: Date;
  }): Date {
    if (params.scheduleType === 'once') {
      if (!params.runAt || Number.isNaN(params.runAt.getTime())) {
        throw new ValidationError('1회 예약에는 유효한 실행 시각(run_at)이 필요합니다.');
      }
      return params.runAt;
    }

    if (!params.cronExpr || !params.cronExpr.trim()) {
      throw new ValidationError('반복 예약에는 Cron 표현식(cron_expr)이 필요합니다.');
    }
    this.cronCalculator.validate(params.cronExpr, params.timezone);
    return this.cronCalculator.nextOccurrence(params.cronExpr, params.timezone, params.now);
  }
}

export class RunDueSchedulesUseCase {
  constructor(
    private readonly scheduleRepo: ScheduleRepository,
    private readonly cronCalculator: CronCalculator,
    private readonly jobExecution: JobExecutionUseCases,
    private readonly settingsUseCases: SettingsUseCases,
    private readonly clock: Clock,
    private readonly lockDurationMs: number = 60_000,
  ) {}

  async execute(maxBatch = 20): Promise<RunDueSchedulesResult> {
    const jobIds: string[] = [];

    for (let i = 0; i < maxBatch; i++) {
      const now = this.clock.now();
      const lockUntil = new Date(now.getTime() + this.lockDurationMs);
      const claimed = await this.scheduleRepo.claimNextDue(now, lockUntil);
      if (!claimed) {
        break;
      }

      const nextRunAt =
        claimed.scheduleType === 'cron' && claimed.cronExpr
          ? this.cronCalculator.nextOccurrence(claimed.cronExpr, claimed.timezone, now)
          : null;

      try {
        const settings = await this.settingsUseCases.getRuntimeSettings();
        const job = await this.jobExecution.startJob({
          blueprintId: claimed.blueprintId,
          title: claimed.title,
          inputs: claimed.inputs,
          settings,
        });
        jobIds.push(job.id);

        const updated = claimed.markTriggered({
          jobId: job.id,
          now: this.clock.now(),
          nextRunAt,
          error: job.errorMessage,
        });
        await this.scheduleRepo.update(updated);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const failed = claimed.markTriggered({
          jobId: null,
          now: this.clock.now(),
          nextRunAt,
          error: message,
        });
        await this.scheduleRepo.update(failed);
      }
    }

    return {
      triggeredCount: jobIds.length,
      jobIds,
    };
  }
}
