import type { ArtifactPayload } from '../../domain/entities/artifact.ts';
import type {
  AssetKind,
  ContentAsset,
  CreateAssetInput,
  MergePersonaInput,
  UpdateAssetInput,
} from '../../domain/entities/asset.ts';
import type {
  ApplyHoloboxPersonaPayload,
  ApplyHoloboxPersonaResponse,
  ApplyHoloboxReactionPayload,
  ApplyHoloboxReactionResponse,
  HoloboxPersonaListResponse,
  HoloboxReactionListResponse,
  HoloboxStudioStatus,
} from '../../domain/entities/holobox.ts';
import type {
  DecisionPayload,
  ExecutionMode,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
  TriggerNextStepsResult,
} from '../../domain/entities/job.ts';
import type { JobWorkflowProgress } from '../../domain/entities/workflowProgress.ts';
import type { Project } from '../../domain/entities/project.ts';
import type { N8nTestResult, RuntimeSettings } from '../../domain/entities/settings.ts';

export interface TriggerNextStepsInput {
  action_ids?: string[];
  action_id?: string;
  label?: string;
  webhook_url?: string;
  inputs?: Record<string, unknown>;
  edited_artifact?: ArtifactPayload | null;
  save_before_run?: boolean;
  execution_mode?: ExecutionMode;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  color?: string | null;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  color?: string | null;
}

export interface BulkAssignProjectResult {
  updated_count: number;
  project_id: string | null;
}

export interface JobGateway {
  getJobStats(): Promise<JobStats>;
  listJobs(params?: { status?: JobStatus; projectId?: string }): Promise<Job[]>;
  getJobDetail(id: string): Promise<JobDetail>;
  submitDecision(jobId: string, checkpointId: string, decision: DecisionPayload): Promise<JobDetail>;
  discardJob(jobId: string): Promise<JobDetail>;
  deleteJob(jobId: string): Promise<void>;
  triggerNextSteps(jobId: string, payload: TriggerNextStepsInput): Promise<TriggerNextStepsResult>;
  assignJobProject(jobId: string, projectId: string | null): Promise<JobDetail>;
  bulkAssignProject(jobIds: string[], projectId: string | null): Promise<BulkAssignProjectResult>;
  syncJobStatus(jobId: string): Promise<JobDetail>;
  getJobWorkflowProgress(jobId: string): Promise<JobWorkflowProgress>;
}

export interface ProjectGateway {
  listProjects(): Promise<Project[]>;
  createProject(input: CreateProjectInput): Promise<Project>;
  updateProject(projectId: string, input: UpdateProjectInput): Promise<Project>;
  deleteProject(projectId: string): Promise<void>;
}

export interface SettingsGateway {
  getSettings(): Promise<RuntimeSettings>;
  updateSettings(data: Partial<RuntimeSettings>): Promise<RuntimeSettings>;
  testN8n(): Promise<N8nTestResult>;
}

export interface AssetGateway {
  listAssets(params?: { projectKey?: string; kind?: AssetKind }): Promise<ContentAsset[]>;
  getAsset(assetId: string): Promise<ContentAsset>;
  createAsset(input: CreateAssetInput): Promise<ContentAsset>;
  mergePersona(assetId: string, input: MergePersonaInput): Promise<ContentAsset>;
  updateAsset(assetId: string, input: UpdateAssetInput): Promise<ContentAsset>;
  deleteAsset(assetId: string): Promise<void>;
}

export interface HoloboxGateway {
  getStatus(): Promise<HoloboxStudioStatus>;
  listPersonas(): Promise<HoloboxPersonaListResponse>;
  listPersonaReactions(personaId: string): Promise<HoloboxReactionListResponse>;
  applyPersona(payload: ApplyHoloboxPersonaPayload): Promise<ApplyHoloboxPersonaResponse>;
  applyReaction(payload: ApplyHoloboxReactionPayload): Promise<ApplyHoloboxReactionResponse>;
}
