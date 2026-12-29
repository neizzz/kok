import { z } from 'zod';
import type { Artifact } from '../../domain/entities/artifact.js';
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
  type: z.enum(['image', 'video', 'audio', 'file']).default('image'),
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
