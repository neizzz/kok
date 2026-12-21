import type { Blueprint, BlueprintInput } from '../../domain/entities/blueprint.ts';
import type {
  DecisionPayload,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
} from '../../domain/entities/job.ts';
import type { Schedule, ScheduleCreateInput, ScheduleStatus } from '../../domain/entities/schedule.ts';
import type {
  ImportTemplatesResult,
  N8nTestResult,
  N8nWorkflowSummary,
  RuntimeSettings,
} from '../../domain/entities/settings.ts';

export interface CreateJobInput {
  blueprint_id: string;
  title?: string;
  inputs: Record<string, unknown>;
}

export interface TriggerFollowUpInput {
  action_id?: string;
  label?: string;
  webhook_url?: string;
  inputs?: Record<string, unknown>;
}

export interface JobGateway {
  getJobStats(): Promise<JobStats>;
  listJobs(params?: { status?: JobStatus; blueprint_id?: string }): Promise<Job[]>;
  createJob(data: CreateJobInput): Promise<Job>;
  getJobDetail(id: string): Promise<JobDetail>;
  submitDecision(jobId: string, checkpointId: string, decision: DecisionPayload): Promise<JobDetail>;
  triggerFollowUp(jobId: string, payload: TriggerFollowUpInput): Promise<Job>;
  syncJobStatus(jobId: string): Promise<JobDetail>;
}

export interface BlueprintGateway {
  listBlueprints(): Promise<Blueprint[]>;
  createBlueprint(data: BlueprintInput): Promise<Blueprint>;
  updateBlueprint(id: string, data: Partial<BlueprintInput>): Promise<Blueprint>;
  deleteBlueprint(id: string): Promise<void>;
  cloneBlueprintWorkflow(id: string, newWorkflowName?: string): Promise<Blueprint>;
  seedStarterBlueprint(): Promise<{ seeded_blueprints: number }>;
}

export interface ScheduleGateway {
  listSchedules(params?: { status?: ScheduleStatus; blueprint_id?: string }): Promise<Schedule[]>;
  createSchedule(data: ScheduleCreateInput): Promise<Schedule>;
  pauseSchedule(id: string): Promise<Schedule>;
  resumeSchedule(id: string): Promise<Schedule>;
  deleteSchedule(id: string): Promise<void>;
  runScheduleNow(id: string): Promise<Job>;
}

export interface SettingsGateway {
  getSettings(): Promise<RuntimeSettings>;
  updateSettings(data: Partial<RuntimeSettings>): Promise<RuntimeSettings>;
  testN8n(): Promise<N8nTestResult>;
  listN8nWorkflows(): Promise<N8nWorkflowSummary[]>;
  activateN8nWorkflow(workflowId: string): Promise<N8nWorkflowSummary>;
  deactivateN8nWorkflow(workflowId: string): Promise<N8nWorkflowSummary>;
  importStarterTemplates(): Promise<ImportTemplatesResult>;
}
