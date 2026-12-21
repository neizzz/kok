import type { Checkpoint } from '../../domain/entities/checkpoint.js';
import type { Job, JobStats, JobStatus } from '../../domain/entities/job.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';

export interface ListJobsFilter {
  status?: JobStatus;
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
