import {
  buildCronScheduleInput,
  buildOnceScheduleInput,
  formatDefaultScheduleDateTime,
  type Schedule,
  type ScheduleStatus,
} from '../../domain/entities/schedule.ts';
import type { Job } from '../../domain/entities/job.ts';
import type { ScheduleGateway } from '../ports/gateways.ts';
import type { Clock } from '../ports/system.ts';

export class ScheduleUseCases {
  private readonly scheduleGateway: ScheduleGateway;
  private readonly clock: Clock;

  constructor(scheduleGateway: ScheduleGateway, clock: Clock) {
    this.scheduleGateway = scheduleGateway;
    this.clock = clock;
  }

  getDefaultLocalDateTime(): string {
    return formatDefaultScheduleDateTime(this.clock.now());
  }

  list(params?: { status?: ScheduleStatus; blueprint_id?: string }): Promise<Schedule[]> {
    return this.scheduleGateway.listSchedules(params);
  }

  listActive(): Promise<Schedule[]> {
    return this.scheduleGateway.listSchedules({ status: 'active' });
  }

  createOnce(params: {
    blueprintId: string;
    title: string;
    inputs: Record<string, unknown>;
    runAtLocal: string;
    timezone: string;
  }): Promise<Schedule> {
    const payload = buildOnceScheduleInput(params);
    return this.scheduleGateway.createSchedule(payload);
  }

  createCron(params: {
    blueprintId: string;
    title: string;
    inputs: Record<string, unknown>;
    cronExpr: string;
    timezone: string;
  }): Promise<Schedule> {
    const payload = buildCronScheduleInput(params);
    return this.scheduleGateway.createSchedule(payload);
  }

  pause(id: string): Promise<Schedule> {
    return this.scheduleGateway.pauseSchedule(id);
  }

  resume(id: string): Promise<Schedule> {
    return this.scheduleGateway.resumeSchedule(id);
  }

  remove(id: string): Promise<void> {
    return this.scheduleGateway.deleteSchedule(id);
  }

  runNow(id: string): Promise<Job> {
    return this.scheduleGateway.runScheduleNow(id);
  }
}
