import { z } from 'zod';
import type { CreateAssetInput, MediaSourceInput, MergePersonaInput } from '../../application/useCases/assets.js';
import type { Artifact } from '../../domain/entities/artifact.js';
import { ASSET_KINDS } from '../../domain/entities/asset.js';
import { HOLOBOX_REACTION_TRIGGER_TYPES } from '../../domain/entities/holobox.js';
import type { Decision } from '../../domain/entities/checkpoint.js';
import type { NextStepAction } from '../../domain/entities/job.js';

export const nextStepActionSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  description: z.string().default(''),
  n8n_workflow_id: z.string().nullable().optional().default(null),
  webhook_url: z.string().min(1),
});

export const mediaItemSchema = z.object({
  type: z.enum(['image', 'video', 'audio', 'embed', 'file']).default('image'),
  url: z.string(),
  caption: z.string().default(''),
});

export const artifactPayloadSchema = z.object({
  content_type: z.enum(['markdown', 'text', 'html', 'json', 'media']).default('markdown'),
  title: z.string().default(''),
  body: z.string().default(''),
  media: z.array(mediaItemSchema).default([]),
  metadata: z.record(z.unknown()).default({}),
});

export const jobStatusSchema = z.enum([
  'queued',
  'running',
  'waiting_review',
  'completed',
  'discarded',
  'failed',
]);

export const listJobsQuerySchema = z.object({
  status: jobStatusSchema.optional(),
  project_id: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional().default(''),
  color: z.string().max(32).nullable().optional().default(null),
});

export const updateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
});

export const assignJobProjectSchema = z.object({
  project_id: z.string().min(1).nullable(),
});

export const bulkAssignProjectSchema = z.object({
  job_ids: z.array(z.string().min(1)).min(1).max(200),
  project_id: z.string().min(1).nullable(),
});

export const triggerNextStepsSchema = z.object({
  action_ids: z.array(z.string().min(1)).optional().default([]),
  action_id: z.string().nullable().optional().default(null),
  label: z.string().nullable().optional().default(null),
  webhook_url: z.string().nullable().optional().default(null),
  inputs: z.record(z.unknown()).default({}),
  edited_artifact: artifactPayloadSchema.nullable().optional().default(null),
  save_before_run: z.boolean().optional().default(true),
  execution_mode: z.enum(['immediate', 'nightly']).optional().default('immediate'),
});

export const decisionActionSchema = z.enum(['approve', 'revise', 'discard']);

export const decisionPayloadSchema = z.object({
  action: decisionActionSchema,
  feedback: z.string().default(''),
  edited_artifact: artifactPayloadSchema.nullable().optional().default(null),
  extra_params: z.record(z.unknown()).default({}),
});

export const checkpointWebhookSchema = z.object({
  job_id: z.string().nullable().optional().default(null),
  project_id: z.string().nullable().optional().default(null),
  project_name: z.string().nullable().optional().default(null),
  title: z.string().nullable().optional().default(null),
  source_name: z.string().nullable().optional().default(null),
  workflow_name: z.string().nullable().optional().default(null),
  n8n_workflow_id: z.string().nullable().optional().default(null),
  inputs: z.record(z.unknown()).optional().default({}),
  step_key: z.string().default('review'),
  step_name: z.string().default('피드 검토'),
  resume_url: z.string().optional().default(''),
  n8n_execution_id: z.string().nullable().optional().default(null),
  artifact: artifactPayloadSchema,
  available_actions: z.array(decisionActionSchema).default(['approve', 'discard']),
  next_steps: z.array(nextStepActionSchema).optional().default([]),
  follow_up_actions: z.array(nextStepActionSchema).optional().default([]),
});

export const completeWebhookSchema = z.object({
  job_id: z.string().nullable().optional().default(null),
  project_id: z.string().nullable().optional().default(null),
  project_name: z.string().nullable().optional().default(null),
  title: z.string().nullable().optional().default(null),
  source_name: z.string().nullable().optional().default(null),
  workflow_name: z.string().nullable().optional().default(null),
  n8n_workflow_id: z.string().nullable().optional().default(null),
  n8n_execution_id: z.string().nullable().optional().default(null),
  final_artifact: artifactPayloadSchema,
  next_steps: z.array(nextStepActionSchema).optional().default([]),
  follow_up_actions: z.array(nextStepActionSchema).optional().default([]),
});

export const errorWebhookSchema = z.object({
  job_id: z.string().min(1),
  n8n_execution_id: z.string().nullable().optional().default(null),
  error_message: z.string().default('Workflow execution failed'),
});

export const settingsUpdateSchema = z.object({
  n8n_base_url: z.string().nullable().optional(),
  n8n_public_url: z.string().nullable().optional(),
  n8n_api_key: z.string().nullable().optional(),
  webhook_secret: z.string().nullable().optional(),
  callback_base_url: z.string().nullable().optional(),
});

export function toDomainNextStep(raw: z.infer<typeof nextStepActionSchema>): NextStepAction {
  return {
    id: raw.id,
    label: raw.label,
    description: raw.description,
    n8nWorkflowId: raw.n8n_workflow_id ?? null,
    webhookUrl: raw.webhook_url,
  };
}

export function toDomainArtifact(raw: z.infer<typeof artifactPayloadSchema>): Artifact {
  return {
    contentType: raw.content_type,
    title: raw.title,
    body: raw.body,
    media: raw.media,
    metadata: raw.metadata,
  };
}

export function toDomainDecision(raw: z.infer<typeof decisionPayloadSchema>): Decision {
  return {
    action: raw.action,
    feedback: raw.feedback,
    editedArtifact: raw.edited_artifact ? toDomainArtifact(raw.edited_artifact) : null,
    extraParams: raw.extra_params,
  };
}

export const assetKindSchema = z.enum(ASSET_KINDS);
export const holoboxBaseThemeSchema = z.enum(['vivi', 'ttori', 'bongpro']);

const mediaSourceInputSchema = z.object({
  url: z.string().min(1),
  label: z.string().max(160).nullable().optional(),
  mime_type: z.string().max(120).nullable().optional(),
});

const personaVoiceMetaSchema = z.object({
  voice: z.string().nullable().optional(),
  style_blend: z.unknown().optional(),
  processing: z.unknown().optional(),
  instruct: z.string().nullable().optional(),
  recipe_url: z.string().nullable().optional(),
  tts_engine: z.string().nullable().optional(),
  speed: z.number().nullable().optional(),
});

const personaAssetInputSchema = z.object({
  persona_id: z.string().max(80).nullable().optional(),
  persona_name: z.string().max(120).nullable().optional(),
  base_theme: holoboxBaseThemeSchema.nullable().optional(),
  vrm: mediaSourceInputSchema.nullable().optional(),
  voice: mediaSourceInputSchema.nullable().optional(),
  voice_meta: personaVoiceMetaSchema.nullable().optional(),
  illustration: mediaSourceInputSchema.nullable().optional(),
  illustrations: z.array(mediaSourceInputSchema).max(16).optional(),
  expressions_count: z.number().int().nullable().optional(),
  spring_bones_count: z.number().int().nullable().optional(),
  notes: z.string().max(10_000).optional(),
});

const shortsRigAssetInputSchema = z.object({
  vrma: mediaSourceInputSchema.nullable().optional(),
  bvh: mediaSourceInputSchema.nullable().optional(),
  audio: mediaSourceInputSchema.nullable().optional(),
  video: mediaSourceInputSchema.nullable().optional(),
  rig_data: mediaSourceInputSchema.nullable().optional(),
  thumbnail: mediaSourceInputSchema.nullable().optional(),
  duration_sec: z.number().nullable().optional(),
  fps: z.number().nullable().optional(),
  estimated_bpm: z.number().nullable().optional(),
  has_body: z.boolean().optional(),
  has_face: z.boolean().optional(),
  body_detection_rate: z.number().nullable().optional(),
  face_detection_rate: z.number().nullable().optional(),
  source_url: z.string().nullable().optional(),
});

const cameraDirectionAssetInputSchema = z.object({
  camera_timeline: z.record(z.unknown()).nullable().optional(),
  stage_spec: z.record(z.unknown()).nullable().optional(),
  backdrop: mediaSourceInputSchema.nullable().optional(),
  base_theme: holoboxBaseThemeSchema.nullable().optional(),
  cue_count: z.number().int().min(0).optional(),
});

const vrmAssetInputSchema = z.object({
  file: mediaSourceInputSchema.nullable().optional(),
  preview_image: mediaSourceInputSchema.nullable().optional(),
  persona_id: z.string().max(80).nullable().optional(),
  persona_name: z.string().max(120).nullable().optional(),
  base_theme: holoboxBaseThemeSchema.nullable().optional(),
  expressions_count: z.number().int().nullable().optional(),
  spring_bones_count: z.number().int().nullable().optional(),
});

const voiceAssetInputSchema = z.object({
  file: mediaSourceInputSchema.nullable().optional(),
  voice_meta: personaVoiceMetaSchema.nullable().optional(),
  persona_id: z.string().max(80).nullable().optional(),
  persona_name: z.string().max(120).nullable().optional(),
});

const promptAssetInputSchema = z.object({
  content: z.string().max(30_000).default(''),
  persona_id: z.string().max(80).nullable().optional(),
  persona_name: z.string().max(120).nullable().optional(),
  base_theme: holoboxBaseThemeSchema.nullable().optional(),
  traits: z.record(z.unknown()).nullable().optional(),
});

const backdropAssetInputSchema = z.object({
  file: mediaSourceInputSchema.nullable().optional(),
  base_theme: holoboxBaseThemeSchema.nullable().optional(),
  stage_spec: z.record(z.unknown()).nullable().optional(),
});

const genericAssetInputSchema = z.object({
  files: z.array(mediaSourceInputSchema).max(24).optional(),
  body: z.string().max(50_000).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const listAssetsQuerySchema = z.object({
  project_key: z.string().min(1).max(64).optional(),
  kind: assetKindSchema.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const createAssetSchema = z.object({
  project_key: z.string().min(1).max(64).default('holobox'),
  kind: assetKindSchema,
  name: z.string().min(1).max(140),
  description: z.string().max(1000).optional().default(''),
  tags: z.array(z.string().max(40)).max(20).optional().default([]),
  thumbnail_url: z.string().nullable().optional(),
  source_job_id: z.string().nullable().optional(),
  persona: personaAssetInputSchema.nullable().optional(),
  vrm: vrmAssetInputSchema.nullable().optional(),
  voice: voiceAssetInputSchema.nullable().optional(),
  prompt: promptAssetInputSchema.nullable().optional(),
  rig: shortsRigAssetInputSchema.nullable().optional(),
  backdrop: backdropAssetInputSchema.nullable().optional(),
  camera: cameraDirectionAssetInputSchema.nullable().optional(),
  generic: genericAssetInputSchema.nullable().optional(),
});

export const mergePersonaAssetSchema = personaAssetInputSchema.extend({
  source_job_id: z.string().nullable().optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  description: z.string().max(1000).nullable().optional(),
});

export const updateAssetSchema = z.object({
  name: z.string().min(1).max(140).optional(),
  description: z.string().max(1000).nullable().optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  project_key: z.string().min(1).max(64).optional(),
  clear_persona_slots: z.array(z.enum(['vrm', 'voice', 'illustration'])).optional(),
  prompt_content: z.string().max(30_000).optional(),
});

export const applyHoloboxPersonaSchema = z.object({
  persona_id: z.string().min(1).max(64),
  persona_name: z.string().min(1).max(120),
  base_theme: holoboxBaseThemeSchema.optional().default('vivi'),
  vrm_asset_id: z.string().min(1).nullable().optional(),
  voice_asset_id: z.string().min(1).nullable().optional(),
  prompt_asset_id: z.string().min(1).nullable().optional(),
  prompt_text: z.string().max(30_000).nullable().optional(),
  save_profile_asset: z.boolean().optional().default(true),
});

export const applyHoloboxReactionSchema = z.object({
  persona_id: z.string().min(1).max(64),
  reaction_id: z.string().max(64).nullable().optional(),
  reaction_name: z.string().min(1).max(120),
  trigger_type: z.enum(HOLOBOX_REACTION_TRIGGER_TYPES).optional().default('manual'),
  trigger_keywords: z.array(z.string().max(40)).max(20).optional().default([]),
  min_superchat_krw: z.number().int().positive().nullable().optional(),
  vrma_asset_id: z.string().min(1).nullable().optional(),
  backdrop_asset_id: z.string().min(1).nullable().optional(),
  camera_asset_id: z.string().min(1).nullable().optional(),
  base_theme: holoboxBaseThemeSchema.nullable().optional(),
  include_rig_audio: z.boolean().optional().default(true),
  activate_now: z.boolean().optional().default(false),
});

function toMediaSource(
  raw?: z.infer<typeof mediaSourceInputSchema> | null,
): MediaSourceInput | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  return {
    url: raw.url,
    label: raw.label ?? null,
    mimeType: raw.mime_type ?? null,
  };
}

function toVoiceMeta(raw?: z.infer<typeof personaVoiceMetaSchema> | null) {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  return {
    voice: raw.voice ?? null,
    styleBlend: raw.style_blend,
    processing: raw.processing,
    instruct: raw.instruct ?? null,
    recipeUrl: raw.recipe_url ?? null,
    ttsEngine: raw.tts_engine ?? null,
    speed: raw.speed ?? null,
  };
}

export function toCreateAssetInput(raw: z.infer<typeof createAssetSchema>): CreateAssetInput {
  return {
    projectKey: raw.project_key,
    kind: raw.kind,
    name: raw.name,
    description: raw.description,
    tags: raw.tags,
    thumbnailUrl: raw.thumbnail_url ?? null,
    sourceJobId: raw.source_job_id ?? null,
    persona: raw.persona
      ? {
          personaId: raw.persona.persona_id ?? null,
          personaName: raw.persona.persona_name ?? null,
          baseTheme: raw.persona.base_theme ?? null,
          vrm: toMediaSource(raw.persona.vrm),
          voice: toMediaSource(raw.persona.voice),
          voiceMeta: toVoiceMeta(raw.persona.voice_meta),
          illustration: toMediaSource(raw.persona.illustration),
          illustrations: raw.persona.illustrations
            ?.map((item) => toMediaSource(item))
            .filter((item): item is MediaSourceInput => Boolean(item)),
          expressionsCount: raw.persona.expressions_count ?? null,
          springBonesCount: raw.persona.spring_bones_count ?? null,
          notes: raw.persona.notes,
        }
      : null,
    vrm: raw.vrm
      ? {
          file: toMediaSource(raw.vrm.file),
          previewImage: toMediaSource(raw.vrm.preview_image),
          personaId: raw.vrm.persona_id ?? null,
          personaName: raw.vrm.persona_name ?? null,
          baseTheme: raw.vrm.base_theme ?? null,
          expressionsCount: raw.vrm.expressions_count ?? null,
          springBonesCount: raw.vrm.spring_bones_count ?? null,
        }
      : null,
    voice: raw.voice
      ? {
          file: toMediaSource(raw.voice.file),
          voiceMeta: toVoiceMeta(raw.voice.voice_meta),
          personaId: raw.voice.persona_id ?? null,
          personaName: raw.voice.persona_name ?? null,
        }
      : null,
    prompt: raw.prompt
      ? {
          content: raw.prompt.content,
          personaId: raw.prompt.persona_id ?? null,
          personaName: raw.prompt.persona_name ?? null,
          baseTheme: raw.prompt.base_theme ?? null,
          traits: raw.prompt.traits ?? null,
        }
      : null,
    rig: raw.rig
      ? {
          vrma: toMediaSource(raw.rig.vrma),
          bvh: toMediaSource(raw.rig.bvh),
          audio: toMediaSource(raw.rig.audio),
          video: toMediaSource(raw.rig.video),
          rigData: toMediaSource(raw.rig.rig_data),
          thumbnail: toMediaSource(raw.rig.thumbnail),
          durationSec: raw.rig.duration_sec ?? null,
          fps: raw.rig.fps ?? null,
          estimatedBpm: raw.rig.estimated_bpm ?? null,
          hasBody: raw.rig.has_body,
          hasFace: raw.rig.has_face,
          bodyDetectionRate: raw.rig.body_detection_rate ?? null,
          faceDetectionRate: raw.rig.face_detection_rate ?? null,
          sourceUrl: raw.rig.source_url ?? null,
        }
      : null,
    backdrop: raw.backdrop
      ? {
          file: toMediaSource(raw.backdrop.file),
          baseTheme: raw.backdrop.base_theme ?? null,
          stageSpec: raw.backdrop.stage_spec ?? null,
        }
      : null,
    camera: raw.camera
      ? {
          cameraTimeline: raw.camera.camera_timeline ?? null,
          stageSpec: raw.camera.stage_spec ?? null,
          backdrop: toMediaSource(raw.camera.backdrop),
          baseTheme: raw.camera.base_theme ?? null,
          cueCount: raw.camera.cue_count,
        }
      : null,
    generic: raw.generic
      ? {
          files: raw.generic.files
            ?.map((item) => toMediaSource(item))
            .filter((item): item is MediaSourceInput => Boolean(item)),
          body: raw.generic.body,
          metadata: raw.generic.metadata,
        }
      : null,
  };
}

export function toMergePersonaInput(
  raw: z.infer<typeof mergePersonaAssetSchema>,
): MergePersonaInput {
  return {
    personaId: raw.persona_id,
    personaName: raw.persona_name,
    baseTheme: raw.base_theme,
    vrm: toMediaSource(raw.vrm),
    voice: toMediaSource(raw.voice),
    voiceMeta: toVoiceMeta(raw.voice_meta),
    illustration: toMediaSource(raw.illustration),
    illustrations: raw.illustrations
      ?.map((item) => toMediaSource(item))
      .filter((item): item is MediaSourceInput => Boolean(item)),
    expressionsCount: raw.expressions_count,
    springBonesCount: raw.spring_bones_count,
    notes: raw.notes,
    sourceJobId: raw.source_job_id,
    tags: raw.tags,
    description: raw.description,
  };
}
