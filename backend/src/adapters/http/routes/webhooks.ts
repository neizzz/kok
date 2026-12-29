import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { JobExecutionUseCases, JobHitlUseCases } from '../../../application/useCases/jobs.js';
import type { SettingsUseCases } from '../../../application/useCases/settings.js';
import { UnauthorizedError } from '../../../domain/errors.js';
import { presentCheckpoint, presentJob } from '../presenters.js';
import {
  checkpointWebhookSchema,
  completeWebhookSchema,
  errorWebhookSchema,
  toDomainArtifact,
  toDomainNextStep,
} from '../schemas.js';

export interface WebhookRoutesDeps {
  jobHitl: JobHitlUseCases;
  jobExecution: JobExecutionUseCases;
  settings: SettingsUseCases;
}

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

async function verifyWebhookSecret(
  request: FastifyRequest,
  settingsUseCases: SettingsUseCases,
): Promise<void> {
  const settings = await settingsUseCases.getRuntimeSettings();
  const expected = settings.webhookSecret;
  if (!expected) {
    return;
  }

  const rawHeader = request.headers['x-webhook-secret'];
  const provided = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!provided || !safeCompareSecret(provided, expected)) {
    throw new UnauthorizedError('Invalid or missing X-Webhook-Secret header');
  }
}

export function registerWebhookRoutes(app: FastifyInstance, deps: WebhookRoutesDeps): void {
  const handleFeedOrCheckpoint = async (request: FastifyRequest) => {
    await verifyWebhookSecret(request, deps.settings);
    const body = checkpointWebhookSchema.parse(request.body);
    const rawNextSteps = body.next_steps.length > 0 ? body.next_steps : body.follow_up_actions;
    const checkpoint = await deps.jobHitl.ingestCheckpointWebhook({
      jobId: body.job_id,
      projectId: body.project_id,
      projectName: body.project_name,
      title: body.title,
      sourceName: body.source_name ?? body.workflow_name,
      n8nWorkflowId: body.n8n_workflow_id,
      inputs: body.inputs,
      stepKey: body.step_key,
      stepName: body.step_name,
      resumeUrl: body.resume_url,
      n8nExecutionId: body.n8n_execution_id,
      artifact: toDomainArtifact(body.artifact),
      availableActions: body.available_actions,
      nextSteps: rawNextSteps.map(toDomainNextStep),
    });
    return presentCheckpoint(checkpoint);
  };

  app.post('/api/webhooks/n8n/feed', async (request, reply) => {
    const result = await handleFeedOrCheckpoint(request);
    return reply.status(201).send(result);
  });

  app.post('/api/webhooks/n8n/checkpoint', async (request, reply) => {
    const result = await handleFeedOrCheckpoint(request);
    return reply.status(201).send(result);
  });

  app.post('/api/webhooks/n8n/complete', async (request) => {
    await verifyWebhookSecret(request, deps.settings);
    const body = completeWebhookSchema.parse(request.body);
    const rawNextSteps = body.next_steps.length > 0 ? body.next_steps : body.follow_up_actions;
    const job = await deps.jobHitl.completeFromWebhook({
      jobId: body.job_id,
      projectId: body.project_id,
      projectName: body.project_name,
      title: body.title,
      sourceName: body.source_name ?? body.workflow_name,
      n8nWorkflowId: body.n8n_workflow_id,
      n8nExecutionId: body.n8n_execution_id,
      finalArtifact: toDomainArtifact(body.final_artifact),
      nextSteps: rawNextSteps.map(toDomainNextStep),
    });
    return presentJob(job);
  });

  app.post('/api/webhooks/n8n/error', async (request) => {
    await verifyWebhookSecret(request, deps.settings);
    const body = errorWebhookSchema.parse(request.body);
    const job = await deps.jobHitl.failFromWebhook({
      jobId: body.job_id,
      n8nExecutionId: body.n8n_execution_id,
      errorMessage: body.error_message,
    });
    return presentJob(job);
  });

  app.post('/api/webhooks/n8n/batch/claim-queued', async (request) => {
    await verifyWebhookSecret(request, deps.settings);
    const settings = await deps.settings.getRuntimeSettings();
    const claimed = await deps.jobExecution.claimNextQueuedForBatch(settings);
    if (!claimed) {
      return { has_job: false, job: null };
    }
    return {
      has_job: true,
      job: {
        id: claimed.id,
        title: claimed.title,
        action_id: claimed.actionId,
        action_label: claimed.actionLabel,
        webhook_url: claimed.webhookUrl,
        n8n_workflow_id: claimed.n8nWorkflowId,
        scheduled_at: claimed.scheduledAt,
        payload: claimed.payload,
      },
    };
  });
}
