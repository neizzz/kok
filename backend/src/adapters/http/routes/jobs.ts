import type { FastifyInstance } from 'fastify';
import type {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from '../../../application/useCases/jobs.js';
import type { SettingsUseCases } from '../../../application/useCases/settings.js';
import { presentJob, presentJobDetail, presentJobStats } from '../presenters.js';
import {
  decisionPayloadSchema,
  jobCreateSchema,
  jobFollowUpSchema,
  listJobsQuerySchema,
  toDomainDecision,
} from '../schemas.js';

export interface JobRoutesDeps {
  jobQueries: JobQueryUseCases;
  jobExecution: JobExecutionUseCases;
  jobHitl: JobHitlUseCases;
  settings: SettingsUseCases;
}

export function registerJobRoutes(app: FastifyInstance, deps: JobRoutesDeps): void {
  app.get('/api/jobs/stats', async () => {
    const stats = await deps.jobQueries.getJobStats();
    return presentJobStats(stats);
  });

  app.get('/api/jobs', async (request) => {
    const query = listJobsQuerySchema.parse(request.query);
    const jobs = await deps.jobQueries.listJobs({
      status: query.status,
      blueprintId: query.blueprint_id,
      limit: query.limit,
    });
    return jobs.map(presentJob);
  });

  app.post('/api/jobs', async (request, reply) => {
    const body = jobCreateSchema.parse(request.body);
    const settings = await deps.settings.getRuntimeSettings();
    const job = await deps.jobExecution.startJob({
      blueprintId: body.blueprint_id,
      title: body.title,
      inputs: body.inputs,
      settings,
    });
    return reply.status(201).send(presentJob(job));
  });

  app.get<{ Params: { jobId: string } }>('/api/jobs/:jobId', async (request) => {
    const [detail, settings] = await Promise.all([
      deps.jobQueries.getJobDetail(request.params.jobId),
      deps.settings.getRuntimeSettings(),
    ]);
    return presentJobDetail(detail, settings);
  });

  app.post<{ Params: { jobId: string; checkpointId: string } }>(
    '/api/jobs/:jobId/checkpoints/:checkpointId/decision',
    async (request) => {
      const body = decisionPayloadSchema.parse(request.body);
      const settings = await deps.settings.getRuntimeSettings();
      const detail = await deps.jobHitl.submitDecision({
        jobId: request.params.jobId,
        checkpointId: request.params.checkpointId,
        decision: toDomainDecision(body),
        settings,
      });
      return presentJobDetail(detail, settings);
    },
  );

  app.post<{ Params: { jobId: string } }>(
    '/api/jobs/:jobId/follow-up',
    async (request, reply) => {
      const body = jobFollowUpSchema.parse(request.body);
      const settings = await deps.settings.getRuntimeSettings();
      const child = await deps.jobExecution.triggerFollowUp({
        parentJobId: request.params.jobId,
        actionId: body.action_id,
        label: body.label,
        webhookUrl: body.webhook_url,
        inputs: body.inputs,
        settings,
      });
      return reply.status(201).send(presentJob(child));
    },
  );

  app.post<{ Params: { jobId: string } }>(
    '/api/jobs/:jobId/sync-status',
    async (request) => {
      const settings = await deps.settings.getRuntimeSettings();
      const detail = await deps.jobExecution.syncJobStatus(request.params.jobId, settings);
      return presentJobDetail(detail, settings);
    },
  );
}
