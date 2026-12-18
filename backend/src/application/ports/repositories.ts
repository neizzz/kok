import type { Blueprint } from '../../domain/entities/blueprint.js';
import type { Checkpoint } from '../../domain/entities/checkpoint.js';
import type { Job, JobStats, JobStatus } from '../../domain/entities/job.js';
import type { Schedule, ScheduleStatus } from '../../domain/entities/schedule.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';

export interface BlueprintRepository {
  list(limit?: number): Promise<Blueprint[]>;
  findById(id: string): Promise<Blueprint | null>;
  findBySlug(slug: string): Promise<Blueprint | null>;
  insert(blueprint: Blueprint): Promise<void>;
  update(blueprint: Blueprint): Promise<void>;
  delete(id: string): Promise<boolean>;
}

export interface ListJobsFilter {
  status?: JobStatus;
  blueprintId?: string;
  limit: number;
}

export interface JobRepository {
  list(filter: ListJobsFilter): Promise<Job[]>;
  findById(id: string): Promise<Job | null>;
  findByParentJobId(parentJobId: string, limit?: number): Promise<Job[]>;
  getStats(): Promise<JobStats>;
  insert(job: Job): Promise<void>;
  update(job: Job): Promise<void>;
}

export interface CheckpointRepository {
  findByIdAndJobId(checkpointId: string, jobId: string): Promise<Checkpoint | null>;
  findByJobId(jobId: string, limit?: number): Promise<Checkpoint[]>;
  findLatestByJobId(jobId: string): Promise<Checkpoint | null>;
  countByJobId(jobId: string): Promise<number>;
  expirePendingByJobId(jobId: string, now: Date): Promise<void>;
  insert(checkpoint: Checkpoint): Promise<void>;
  update(checkpoint: Checkpoint): Promise<void>;
}

export interface SettingsRepository {
  getStored(): Promise<Partial<RuntimeSettings> | null>;
  save(settings: RuntimeSettings): Promise<void>;
}

export interface ListSchedulesFilter {
  status?: ScheduleStatus;
  blueprintId?: string;
  limit: number;
}

export interface ScheduleRepository {
  list(filter: ListSchedulesFilter): Promise<Schedule[]>;
  findById(id: string): Promise<Schedule | null>;
  insert(schedule: Schedule): Promise<void>;
  update(schedule: Schedule): Promise<void>;
  delete(id: string): Promise<boolean>;
  claimNextDue(now: Date, lockUntil: Date): Promise<Schedule | null>;
}
