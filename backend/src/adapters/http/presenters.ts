import type { JobDetailResult } from '../../application/useCases/jobs.js';
import type {
  ConnectionTestResult,
  ImportTemplatesOutcome,
} from '../../application/useCases/settings.js';
import type { ExternalWorkflowRecord } from '../../application/ports/workflowEngine.js';
import type { Artifact } from '../../domain/entities/artifact.js';
import type {
  Blueprint,
  FollowUpActionDef,
  InputFieldDef,
} from '../../domain/entities/blueprint.js';
import type { Checkpoint, Decision } from '../../domain/entities/checkpoint.js';
import type { Job, JobStats } from '../../domain/entities/job.js';
import type { Schedule } from '../../domain/entities/schedule.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';

export function presentArtifact(artifact: Artifact) {
  return {
    content_type: artifact.contentType,
    title: artifact.title,
    body: artifact.body,
    media: artifact.media,
    metadata: artifact.metadata,
  };
}

export function presentDecision(decision: Decision) {
  return {
    action: decision.action,
    feedback: decision.feedback,
    edited_artifact: decision.editedArtifact ? presentArtifact(decision.editedArtifact) : null,
    extra_params: decision.extraParams,
  };
}

export function presentInputField(field: InputFieldDef) {
  return {
    key: field.key,
    label: field.label,
    type: field.type,
    required: field.required,
    placeholder: field.placeholder,
    default_value: field.defaultValue,
    options: field.options,
  };
}

export function presentFollowUpAction(action: FollowUpActionDef) {
  return {
    id: action.id,
    label: action.label,
    description: action.description,
    n8n_workflow_id: action.n8nWorkflowId,
    webhook_url: action.webhookUrl,
  };
}

export function presentBlueprint(bp: Blueprint, settings: RuntimeSettings) {
  const editorUrl = bp.n8nWorkflowId
    ? `${settings.n8nPublicUrl}/workflow/${bp.n8nWorkflowId}`
    : null;

  return {
    id: bp.id,
    name: bp.name,
    slug: bp.slug,
    description: bp.description,
    category: bp.category,
    n8n_workflow_id: bp.n8nWorkflowId,
    n8n_workflow_name: bp.n8nWorkflowName,
    trigger_webhook_url: bp.triggerWebhookUrl,
    n8n_editor_url: editorUrl,
    input_schema: bp.inputSchema.map(presentInputField),
    follow_up_actions: bp.followUpActions.map(presentFollowUpAction),
    created_at: bp.createdAt.toISOString(),
    updated_at: bp.updatedAt.toISOString(),
  };
}

export function presentJob(job: Job) {
  return {
    id: job.id,
    blueprint_id: job.blueprintId,
    blueprint_name: job.blueprintName,
    parent_job_id: job.parentJobId,
    trigger_action_label: job.triggerActionLabel,
    title: job.title,
    status: job.status,
    inputs: job.inputs,
    n8n_execution_id: job.n8nExecutionId,
    current_checkpoint_id: job.currentCheckpointId,
    final_artifact: job.finalArtifact ? presentArtifact(job.finalArtifact) : null,
    error_message: job.errorMessage,
    created_at: job.createdAt.toISOString(),
    updated_at: job.updatedAt.toISOString(),
  };
}

export function presentCheckpoint(cp: Checkpoint) {
  return {
    id: cp.id,
    job_id: cp.jobId,
    version: cp.version,
    step_key: cp.stepKey,
    step_name: cp.stepName,
    resume_url: cp.resumeUrl,
    n8n_execution_id: cp.n8nExecutionId,
    status: cp.status,
    artifact: presentArtifact(cp.artifact),
    available_actions: cp.availableActions,
    decision: cp.decision ? presentDecision(cp.decision) : null,
    created_at: cp.createdAt.toISOString(),
    decided_at: cp.decidedAt ? cp.decidedAt.toISOString() : null,
  };
}

export function presentJobDetail(detail: JobDetailResult, settings: RuntimeSettings) {
  const execUrl =
    detail.job.n8nExecutionId && detail.blueprint?.n8nWorkflowId
      ? `${settings.n8nPublicUrl}/workflow/${detail.blueprint.n8nWorkflowId}/executions/${detail.job.n8nExecutionId}`
      : null;

  return {
    ...presentJob(detail.job),
    checkpoints: detail.checkpoints.map(presentCheckpoint),
    child_jobs: detail.childJobs.map(presentJob),
    n8n_execution_url: execUrl,
    follow_up_actions: detail.blueprint
      ? detail.blueprint.followUpActions.map(presentFollowUpAction)
      : [],
  };
}

export function presentJobStats(stats: JobStats) {
  return {
    total: stats.total,
    queued: stats.queued,
    running: stats.running,
    waiting_review: stats.waitingReview,
    completed: stats.completed,
    discarded: stats.discarded,
    failed: stats.failed,
  };
}

export function presentSettings(settings: RuntimeSettings) {
  return {
    n8n_base_url: settings.n8nBaseUrl,
    n8n_public_url: settings.n8nPublicUrl,
    n8n_api_key: settings.n8nApiKey,
    webhook_secret: settings.webhookSecret,
    callback_base_url: settings.callbackBaseUrl,
    updated_at: settings.updatedAt ? settings.updatedAt.toISOString() : null,
  };
}

export function presentConnectionTest(result: ConnectionTestResult) {
  return {
    ok: result.ok,
    message: result.message,
    workflow_count: result.workflowCount,
  };
}

export function presentExternalWorkflow(wf: ExternalWorkflowRecord, settings: RuntimeSettings) {
  return {
    id: wf.id,
    name: wf.name,
    active: wf.active,
    webhook_paths: wf.webhookPaths,
    editor_url: `${settings.n8nPublicUrl}/workflow/${wf.id}`,
  };
}

export function presentImportTemplates(outcome: ImportTemplatesOutcome) {
  return {
    imported: outcome.imported.map((item) => ({
      filename: item.filename,
      workflow_id: item.workflowId,
      workflow_name: item.workflowName,
      status: item.status,
      editor_url: item.workflowId
        ? `${outcome.settings.n8nPublicUrl}/workflow/${item.workflowId}`
        : null,
      error: item.error,
    })),
    seeded_blueprints: outcome.seededBlueprints,
  };
}

export function presentSchedule(schedule: Schedule) {
  return {
    id: schedule.id,
    blueprint_id: schedule.blueprintId,
    blueprint_name: schedule.blueprintName,
    title: schedule.title,
    inputs: schedule.inputs,
    schedule_type: schedule.scheduleType,
    run_at: schedule.runAt ? schedule.runAt.toISOString() : null,
    cron_expr: schedule.cronExpr,
    timezone: schedule.timezone,
    status: schedule.status,
    next_run_at: schedule.nextRunAt ? schedule.nextRunAt.toISOString() : null,
    last_run_at: schedule.lastRunAt ? schedule.lastRunAt.toISOString() : null,
    last_job_id: schedule.lastJobId,
    run_count: schedule.runCount,
    last_error: schedule.lastError,
    created_at: schedule.createdAt.toISOString(),
    updated_at: schedule.updatedAt.toISOString(),
  };
}
