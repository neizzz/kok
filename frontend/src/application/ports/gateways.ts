import type { ArtifactPayload } from '../../domain/entities/artifact.ts';
import type {
  DecisionPayload,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
  TriggerNextStepsResult,
} from '../../domain/entities/job.ts';
import type { N8nTestResult, RuntimeSettings } from '../../domain/entities/settings.ts';

export interface TriggerNextStepsInput {
  action_ids?: string[];
  action_id?: string;
  label?: string;
  webhook_url?: string;
  inputs?: Record<string, unknown>;
  edited_artifact?: ArtifactPayload | null;
  save_before_run?: boolean;
}

export interface JobGateway {
  getJobStats(): Promise<JobStats>;
  listJobs(params?: { status?: JobStatus }): Promise<Job[]>;
  getJobDetail(id: string): Promise<JobDetail>;
  submitDecision(jobId: string, checkpointId: string, decision: DecisionPayload): Promise<JobDetail>;
  discardJob(jobId: string): Promise<JobDetail>;
  triggerNextSteps(jobId: string, payload: TriggerNextStepsInput): Promise<TriggerNextStepsResult>;
  syncJobStatus(jobId: string): Promise<JobDetail>;
}

export interface SettingsGateway {
  getSettings(): Promise<RuntimeSettings>;
  updateSettings(data: Partial<RuntimeSettings>): Promise<RuntimeSettings>;
  testN8n(): Promise<N8nTestResult>;
}
