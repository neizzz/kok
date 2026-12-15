import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { JobHitlUseCases } from '../../../application/useCases/jobs.js';
import type { SettingsUseCases } from '../../../application/useCases/settings.js';
import { UnauthorizedError } from '../../../domain/errors.js';
import { presentCheckpoint, presentJob } from '../presenters.js';
import {
  checkpointWebhookSchema,
  completeWebhookSchema,
  errorWebhookSchema,
  toDomainArtifact,
} from '../schemas.js';

export interface WebhookRoutesDeps {
  jobHitl: JobHitlUseCases;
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
  app.post('/api/webhooks/n8n/checkpoint', async (request, reply) => {
    await verifyWebhookSecret(request, deps.settings);
    const body = checkpointWebhookSchema.parse(request.body);
    const checkpoint = await deps.jobHitl.ingestCheckpointWebhook({
      jobId: body.job_id,
      stepKey: body.step_key,
      stepName: body.step_name,
      resumeUrl: body.resume_url,
      n8nExecutionId: body.n8n_execution_id,
      artifact: toDomainArtifact(body.artifact),
      availableActions: body.available_actions,
    });
    return reply.status(201).send(presentCheckpoint(checkpoint));
  });

  app.post('/api/webhooks/n8n/complete', async (request) => {
    await verifyWebhookSecret(request, deps.settings);
    const body = completeWebhookSchema.parse(request.body);
    const job = await deps.jobHitl.completeFromWebhook({
      jobId: body.job_id,
      n8nExecutionId: body.n8n_execution_id,
      finalArtifact: toDomainArtifact(body.final_artifact),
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
}
