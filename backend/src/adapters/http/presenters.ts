import type {
  ListHoloboxPersonasResult,
  ListHoloboxReactionsResult,
} from '../../application/useCases/holobox.js';
import type { JobDetailResult } from '../../application/useCases/jobs.js';
import type { ConnectionTestResult } from '../../application/useCases/settings.js';
import type { Artifact } from '../../domain/entities/artifact.js';
import type { ContentAsset, StoredMediaFile } from '../../domain/entities/asset.js';
import type { Checkpoint, Decision } from '../../domain/entities/checkpoint.js';
import type {
  HoloboxPersonaApplyResult,
  HoloboxPersonaSummary,
  HoloboxReactionApplyResult,
  HoloboxReactionSummary,
  HoloboxStudioStatus,
} from '../../domain/entities/holobox.js';
import type { Job, JobStats, NextStepAction } from '../../domain/entities/job.js';
import type { Project } from '../../domain/entities/project.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';
import type {
  JobWorkflowProgress,
  WorkflowNodeProgress,
} from '../../domain/entities/workflowProgress.js';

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

export function presentNextStep(action: NextStepAction) {
  return {
    id: action.id,
    label: action.label,
    description: action.description,
    n8n_workflow_id: action.n8nWorkflowId,
    webhook_url: action.webhookUrl,
  };
}

export function presentProject(project: Project) {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    color: project.color,
    created_at: project.createdAt.toISOString(),
    updated_at: project.updatedAt.toISOString(),
  };
}

export function presentJob(job: Job) {
  const sanitizedInputs: Record<string, unknown> = { ...job.inputs };
  delete sanitizedInputs._trigger_webhook_url;
  if (sanitizedInputs._scheduled_dispatch && typeof sanitizedInputs._scheduled_dispatch === 'object') {
    const raw = sanitizedInputs._scheduled_dispatch as Record<string, unknown>;
    sanitizedInputs._scheduled_dispatch = {
      webhook_url: raw.webhook_url ?? null,
      action_id: raw.action_id ?? null,
      action_label: raw.action_label ?? null,
      scheduled_at: raw.scheduled_at ?? null,
    };
  }
  return {
    id: job.id,
    project_id: job.projectId,
    source_name: job.sourceName,
    n8n_workflow_id: job.n8nWorkflowId,
    parent_job_id: job.parentJobId,
    trigger_action_label: job.triggerActionLabel,
    title: job.title,
    status: job.status,
    inputs: sanitizedInputs,
    next_steps: job.nextSteps.map(presentNextStep),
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
    detail.job.n8nExecutionId && detail.job.n8nWorkflowId && settings.n8nPublicUrl
      ? `${settings.n8nPublicUrl}/workflow/${detail.job.n8nWorkflowId}/executions/${detail.job.n8nExecutionId}`
      : null;

  return {
    ...presentJob(detail.job),
    checkpoints: detail.checkpoints.map(presentCheckpoint),
    child_jobs: detail.childJobs.map(presentJob),
    n8n_execution_url: execUrl,
  };
}

function presentWorkflowNodeProgress(node: WorkflowNodeProgress) {
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    kind_label: node.kindLabel,
    role: node.role,
    status: node.status,
    inferred: node.inferred,
    disabled: node.disabled,
    order: node.order,
    depth: node.depth,
    branch_label: node.branchLabel,
    start_time: node.startTime,
    execution_time_ms: node.executionTimeMs,
    runs_count: node.runsCount,
    error_message: node.errorMessage,
  };
}

export function presentJobWorkflowProgress(progress: JobWorkflowProgress) {
  return {
    available: progress.available,
    availability: progress.availability,
    reason: progress.reason,
    workflow_id: progress.workflowId,
    workflow_name: progress.workflowName,
    execution_id: progress.executionId,
    execution_status: progress.executionStatus,
    execution_url: progress.executionUrl,
    workflow_url: progress.workflowUrl,
    started_at: progress.startedAt,
    stopped_at: progress.stoppedAt,
    last_node_executed: progress.lastNodeExecuted,
    current_nodes: progress.currentNodes,
    save_execution_progress_enabled: progress.saveExecutionProgressEnabled,
    summary: {
      total_steps: progress.summary.totalSteps,
      completed_steps: progress.summary.completedSteps,
      running_steps: progress.summary.runningSteps,
      waiting_steps: progress.summary.waitingSteps,
      error_steps: progress.summary.errorSteps,
      skipped_steps: progress.summary.skippedSteps,
      pending_steps: progress.summary.pendingSteps,
      progress_percent: progress.summary.progressPercent,
    },
    nodes: progress.nodes.map(presentWorkflowNodeProgress),
    error_handler_nodes: progress.errorHandlerNodes.map(presentWorkflowNodeProgress),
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

function presentStoredMediaFile(file?: StoredMediaFile | null) {
  if (!file) return null;
  return {
    url: file.url,
    original_url: file.originalUrl,
    storage_key: file.storageKey,
    mime_type: file.mimeType,
    size_bytes: file.sizeBytes,
    label: file.label ?? null,
    mirrored: file.mirrored,
    mirror_error: file.mirrorError ?? null,
  };
}

function presentVoiceMeta(voiceMeta?: {
  voice?: string | null;
  styleBlend?: unknown;
  processing?: unknown;
  instruct?: string | null;
  recipeUrl?: string | null;
  ttsEngine?: string | null;
  speed?: number | null;
} | null) {
  if (!voiceMeta) return null;
  return {
    voice: voiceMeta.voice ?? null,
    style_blend: voiceMeta.styleBlend ?? null,
    processing: voiceMeta.processing ?? null,
    instruct: voiceMeta.instruct ?? null,
    recipe_url: voiceMeta.recipeUrl ?? null,
    tts_engine: voiceMeta.ttsEngine ?? null,
    speed: voiceMeta.speed ?? null,
  };
}

export function presentAsset(asset: ContentAsset) {
  const { data } = asset;
  return {
    id: asset.id,
    project_key: asset.projectKey,
    kind: asset.kind,
    name: asset.name,
    description: asset.description,
    tags: asset.tags,
    thumbnail_url: asset.thumbnailUrl,
    source_job_ids: asset.sourceJobIds,
    data: {
      persona: data.persona
        ? {
            persona_id: data.persona.personaId ?? null,
            persona_name: data.persona.personaName ?? null,
            base_theme: data.persona.baseTheme ?? null,
            vrm: presentStoredMediaFile(data.persona.vrm),
            voice: presentStoredMediaFile(data.persona.voice),
            voice_meta: presentVoiceMeta(data.persona.voiceMeta),
            illustration: presentStoredMediaFile(data.persona.illustration),
            illustrations: (data.persona.illustrations ?? []).map(presentStoredMediaFile),
            expressions_count: data.persona.expressionsCount ?? null,
            spring_bones_count: data.persona.springBonesCount ?? null,
            notes: data.persona.notes ?? '',
          }
        : null,
      vrm: data.vrm
        ? {
            file: presentStoredMediaFile(data.vrm.file),
            preview_image: presentStoredMediaFile(data.vrm.previewImage),
            persona_id: data.vrm.personaId ?? null,
            persona_name: data.vrm.personaName ?? null,
            base_theme: data.vrm.baseTheme ?? null,
            expressions_count: data.vrm.expressionsCount ?? null,
            spring_bones_count: data.vrm.springBonesCount ?? null,
          }
        : null,
      voice: data.voice
        ? {
            file: presentStoredMediaFile(data.voice.file),
            voice_meta: presentVoiceMeta(data.voice.voiceMeta),
            persona_id: data.voice.personaId ?? null,
            persona_name: data.voice.personaName ?? null,
          }
        : null,
      prompt: data.prompt
        ? {
            content: data.prompt.content ?? '',
            persona_id: data.prompt.personaId ?? null,
            persona_name: data.prompt.personaName ?? null,
            base_theme: data.prompt.baseTheme ?? null,
            traits: data.prompt.traits ?? null,
          }
        : null,
      rig: data.rig
        ? {
            vrma: presentStoredMediaFile(data.rig.vrma),
            bvh: presentStoredMediaFile(data.rig.bvh),
            audio: presentStoredMediaFile(data.rig.audio),
            video: presentStoredMediaFile(data.rig.video),
            rig_data: presentStoredMediaFile(data.rig.rigData),
            thumbnail: presentStoredMediaFile(data.rig.thumbnail),
            duration_sec: data.rig.durationSec ?? null,
            fps: data.rig.fps ?? null,
            estimated_bpm: data.rig.estimatedBpm ?? null,
            has_body: data.rig.hasBody ?? true,
            has_face: data.rig.hasFace ?? true,
            body_detection_rate: data.rig.bodyDetectionRate ?? null,
            face_detection_rate: data.rig.faceDetectionRate ?? null,
            source_url: data.rig.sourceUrl ?? null,
          }
        : null,
      backdrop: data.backdrop
        ? {
            file: presentStoredMediaFile(data.backdrop.file),
            base_theme: data.backdrop.baseTheme ?? null,
            stage_spec: data.backdrop.stageSpec ?? null,
          }
        : null,
      camera: data.camera
        ? {
            camera_timeline: data.camera.cameraTimeline ?? null,
            stage_spec: data.camera.stageSpec ?? null,
            backdrop: presentStoredMediaFile(data.camera.backdrop),
            base_theme: data.camera.baseTheme ?? null,
            cue_count: data.camera.cueCount ?? 0,
          }
        : null,
      generic: data.generic
        ? {
            files: (data.generic.files ?? []).map(presentStoredMediaFile),
            body: data.generic.body ?? '',
            metadata: data.generic.metadata ?? {},
          }
        : null,
    },
    created_at: asset.createdAt.toISOString(),
    updated_at: asset.updatedAt.toISOString(),
  };
}

export function presentHoloboxStatus(status: HoloboxStudioStatus) {
  return {
    ok: status.ok,
    base_url: status.baseUrl,
    version: status.version,
    message: status.message,
  };
}

function presentHoloboxPersonaSummary(p: HoloboxPersonaSummary) {
  return {
    id: p.id,
    name: p.name,
    base_theme: p.baseTheme,
    source: p.source,
    has_vrm: p.hasVrm,
    has_voice: p.hasVoice,
    has_prompt: p.hasPrompt,
    reactions_count: p.reactionsCount,
    updated_at: p.updatedAt,
  };
}

export function presentHoloboxPersonaList(result: ListHoloboxPersonasResult) {
  return {
    connected: result.connected,
    base_url: result.baseUrl,
    error: result.error,
    personas: result.personas.map(presentHoloboxPersonaSummary),
  };
}

function presentHoloboxReactionSummary(r: HoloboxReactionSummary) {
  return {
    id: r.id,
    persona_id: r.personaId,
    name: r.name,
    trigger_type: r.triggerType,
    trigger_keywords: r.triggerKeywords,
    min_superchat_krw: r.minSuperchatKrw,
    has_vrma: r.hasVrma,
    has_audio: r.hasAudio,
    has_backdrop: r.hasBackdrop,
    has_camera_timeline: r.hasCameraTimeline,
    has_stage_spec: r.hasStageSpec,
    updated_at: r.updatedAt,
  };
}

export function presentHoloboxReactionList(result: ListHoloboxReactionsResult) {
  return {
    connected: result.connected,
    base_url: result.baseUrl,
    error: result.error,
    reactions: result.reactions.map(presentHoloboxReactionSummary),
  };
}

export function presentHoloboxPersonaApplyResult(res: HoloboxPersonaApplyResult) {
  return {
    applied: res.applied,
    persona_id: res.personaId,
    persona_name: res.personaName,
    base_theme: res.baseTheme,
    profile_path: res.profilePath,
    uploaded_files: res.uploadedFiles,
    saved_profile_asset_id: res.savedProfileAssetId,
    message: res.message,
    holobox_response: res.holoboxResponse ?? null,
  };
}

export function presentHoloboxReactionApplyResult(res: HoloboxReactionApplyResult) {
  return {
    applied: res.applied,
    persona_id: res.personaId,
    reaction_id: res.reactionId,
    reaction_name: res.reactionName,
    uploaded_files: res.uploadedFiles,
    activated: res.activated,
    message: res.message,
    holobox_response: res.holoboxResponse ?? null,
  };
}
