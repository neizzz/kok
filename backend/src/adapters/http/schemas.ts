import { z } from 'zod';
import type { Artifact } from '../../domain/entities/artifact.js';
import type { FollowUpActionDef, InputFieldDef } from '../../domain/entities/blueprint.js';
import type { Decision } from '../../domain/entities/checkpoint.js';

export const inputFieldSchema = z.object({
  key: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  type: z.enum(['text', 'textarea', 'select', 'number', 'tags']).default('text'),
  required: z.boolean().default(true),
  placeholder: z.string().default(''),
  default_value: z.unknown().optional().default(null),
  options: z.array(z.string()).default([]),
});

export const followUpActionSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  description: z.string().default(''),
  n8n_workflow_id: z.string().nullable().optional().default(null),
  webhook_url: z.string().min(1),
});

export const blueprintCreateSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().max(120).nullable().optional().default(null),
  description: z.string().default(''),
  category: z.string().default('general'),
  n8n_workflow_id: z.string().nullable().optional().default(null),
  n8n_workflow_name: z.string().nullable().optional().default(null),
  trigger_webhook_url: z.string().min(1),
  input_schema: z.array(inputFieldSchema).default([]),
  follow_up_actions: z.array(followUpActionSchema).default([]),
});

export const blueprintUpdateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  n8n_workflow_id: z.string().nullable().optional(),
  n8n_workflow_name: z.string().nullable().optional(),
  trigger_webhook_url: z.string().optional(),
  input_schema: z.array(inputFieldSchema).optional(),
  follow_up_actions: z.array(followUpActionSchema).optional(),
});

export const cloneWorkflowSchema = z.object({
  new_workflow_name: z.string().nullable().optional().default(null),
  activate: z.boolean().default(false),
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
  blueprint_id: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const jobCreateSchema = z.object({
  blueprint_id: z.string().min(1),
  title: z.string().nullable().optional().default(null),
  inputs: z.record(z.unknown()).default({}),
});

export const jobFollowUpSchema = z.object({
  action_id: z.string().nullable().optional().default(null),
  label: z.string().nullable().optional().default(null),
  webhook_url: z.string().nullable().optional().default(null),
  inputs: z.record(z.unknown()).default({}),
});

export const decisionActionSchema = z.enum(['approve', 'revise', 'discard']);

export const decisionPayloadSchema = z.object({
  action: decisionActionSchema,
  feedback: z.string().default(''),
  edited_artifact: artifactPayloadSchema.nullable().optional().default(null),
  extra_params: z.record(z.unknown()).default({}),
});

export const checkpointWebhookSchema = z.object({
  job_id: z.string().min(1),
  step_key: z.string().default('review'),
  step_name: z.string().default('검토 대기'),
  resume_url: z.string().min(1),
  n8n_execution_id: z.string().nullable().optional().default(null),
  artifact: artifactPayloadSchema,
  available_actions: z
    .array(decisionActionSchema)
    .default(['approve', 'revise', 'discard']),
});

export const completeWebhookSchema = z.object({
  job_id: z.string().min(1),
  n8n_execution_id: z.string().nullable().optional().default(null),
  final_artifact: artifactPayloadSchema,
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

export const scheduleTypeSchema = z.enum(['once', 'cron']);
export const scheduleStatusSchema = z.enum(['active', 'paused', 'completed']);

export const listSchedulesQuerySchema = z.object({
  status: scheduleStatusSchema.optional(),
  blueprint_id: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const scheduleCreateSchema = z.object({
  blueprint_id: z.string().min(1),
  title: z.string().nullable().optional().default(null),
  inputs: z.record(z.unknown()).default({}),
  schedule_type: scheduleTypeSchema,
  run_at: z.string().datetime({ offset: true }).nullable().optional().default(null),
  cron_expr: z.string().nullable().optional().default(null),
  timezone: z.string().min(1).default('Asia/Seoul'),
});

export const scheduleUpdateSchema = z.object({
  title: z.string().nullable().optional(),
  inputs: z.record(z.unknown()).optional(),
  schedule_type: scheduleTypeSchema.optional(),
  run_at: z.string().datetime({ offset: true }).nullable().optional(),
  cron_expr: z.string().nullable().optional(),
  timezone: z.string().min(1).optional(),
});

export function toDomainInputField(raw: z.infer<typeof inputFieldSchema>): InputFieldDef {
  return {
    key: raw.key,
    label: raw.label,
    type: raw.type,
    required: raw.required,
    placeholder: raw.placeholder,
    defaultValue: raw.default_value ?? null,
    options: raw.options,
  };
}

export function toDomainFollowUpAction(
  raw: z.infer<typeof followUpActionSchema>,
): FollowUpActionDef {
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
