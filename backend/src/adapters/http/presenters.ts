import type { JobDetailResult } from '../../application/useCases/jobs.js';
import type { ConnectionTestResult } from '../../application/useCases/settings.js';
import type { Artifact } from '../../domain/entities/artifact.js';
import type { ContentAsset, StoredMediaFile } from '../../domain/entities/asset.js';
import type { Checkpoint, Decision } from '../../domain/entities/checkpoint.js';
import type { Job, JobStats, NextStepAction } from '../../domain/entities/job.js';
import type { Project } from '../../domain/entities/project.js';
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
            voice_meta: data.persona.voiceMeta
              ? {
                  voice: data.persona.voiceMeta.voice ?? null,
                  style_blend: data.persona.voiceMeta.styleBlend ?? null,
                  processing: data.persona.voiceMeta.processing ?? null,
                  instruct: data.persona.voiceMeta.instruct ?? null,
                  recipe_url: data.persona.voiceMeta.recipeUrl ?? null,
                  tts_engine: data.persona.voiceMeta.ttsEngine ?? null,
                  speed: data.persona.voiceMeta.speed ?? null,
                }
              : null,
            illustration: presentStoredMediaFile(data.persona.illustration),
            illustrations: (data.persona.illustrations ?? []).map(presentStoredMediaFile),
            expressions_count: data.persona.expressionsCount ?? null,
            spring_bones_count: data.persona.springBonesCount ?? null,
            notes: data.persona.notes ?? '',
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
