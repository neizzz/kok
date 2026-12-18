export type InputFieldType = 'text' | 'textarea' | 'select' | 'number' | 'tags';

export interface InputFieldDef {
  key: string;
  label: string;
  type: InputFieldType;
  required: boolean;
  placeholder: string;
  default_value?: unknown;
  options: string[];
}

export interface FollowUpActionDef {
  id: string;
  label: string;
  description: string;
  n8n_workflow_id?: string | null;
  webhook_url: string;
}

export interface Blueprint {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  n8n_workflow_id?: string | null;
  n8n_workflow_name?: string | null;
  trigger_webhook_url: string;
  n8n_editor_url?: string | null;
  input_schema: InputFieldDef[];
  follow_up_actions: FollowUpActionDef[];
  created_at: string;
  updated_at: string;
}

export type BlueprintInput = Omit<
  Blueprint,
  'id' | 'slug' | 'n8n_editor_url' | 'created_at' | 'updated_at'
> & {
  slug?: string;
};

export type JobStatus =
  | 'queued'
  | 'running'
  | 'waiting_review'
  | 'completed'
  | 'discarded'
  | 'failed';

export type DecisionAction = 'approve' | 'revise' | 'discard';
export type CheckpointStatus = 'pending' | 'approved' | 'revised' | 'discarded' | 'expired';

export interface MediaItem {
  type: 'image' | 'video' | 'audio' | 'file';
  url: string;
  caption: string;
}

export interface ArtifactPayload {
  content_type: 'markdown' | 'text' | 'html' | 'json' | 'media';
  title: string;
  body: string;
  media: MediaItem[];
  metadata: Record<string, unknown>;
}

export interface DecisionPayload {
  action: DecisionAction;
  feedback: string;
  edited_artifact?: ArtifactPayload | null;
  extra_params?: Record<string, unknown>;
}

export interface Checkpoint {
  id: string;
  job_id: string;
  version: number;
  step_key: string;
  step_name: string;
  resume_url: string;
  n8n_execution_id?: string | null;
  status: CheckpointStatus;
  artifact: ArtifactPayload;
  available_actions: DecisionAction[];
  decision?: DecisionPayload | null;
  created_at: string;
  decided_at?: string | null;
}

export interface Job {
  id: string;
  blueprint_id: string;
  blueprint_name: string;
  parent_job_id?: string | null;
  trigger_action_label?: string | null;
  title: string;
  status: JobStatus;
  inputs: Record<string, unknown>;
  n8n_execution_id?: string | null;
  current_checkpoint_id?: string | null;
  final_artifact?: ArtifactPayload | null;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobDetail extends Job {
  checkpoints: Checkpoint[];
  child_jobs: Job[];
  n8n_execution_url?: string | null;
  follow_up_actions: FollowUpActionDef[];
}

export interface JobStats {
  total: number;
  queued: number;
  running: number;
  waiting_review: number;
  completed: number;
  discarded: number;
  failed: number;
}

export interface RuntimeSettings {
  n8n_base_url: string;
  n8n_public_url: string;
  n8n_api_key: string;
  webhook_secret: string;
  callback_base_url: string;
  updated_at?: string | null;
}

export interface N8nTestResult {
  ok: boolean;
  message: string;
  workflow_count?: number | null;
}

export interface N8nWorkflowSummary {
  id: string;
  name: string;
  active: boolean;
  webhook_paths: string[];
  editor_url: string;
}

export interface ImportTemplatesResult {
  imported: Array<{
    filename: string;
    workflow_id?: string | null;
    workflow_name: string;
    status: string;
    editor_url?: string | null;
    error?: string | null;
  }>;
  seeded_blueprints: number;
}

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
