import type { FastifyInstance } from 'fastify';
import type {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from '../../../application/useCases/jobs.js';
import type { SettingsUseCases } from '../../../application/useCases/settings.js';
import {
  presentJob,
  presentJobDetail,
  presentJobStats,
  presentJobWorkflowProgress,
} from '../presenters.js';
import {
  assignJobProjectSchema,
  bulkAssignProjectSchema,
  decisionPayloadSchema,
  listJobsQuerySchema,
  toDomainArtifact,
  toDomainDecision,
  triggerNextStepsSchema,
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
    const unassignedOnly = query.project_id === 'unassigned';
    const jobs = await deps.jobQueries.listJobs({
      status: query.status,
      projectId: unassignedOnly ? undefined : query.project_id,
      unassignedOnly,
      limit: query.limit,
    });
    return jobs.map(presentJob);
  });

  app.post('/api/jobs/bulk-project', async (request) => {
    const body = bulkAssignProjectSchema.parse(request.body);
    const result = await deps.jobExecution.assignJobsProjectBulk(body.job_ids, body.project_id);
    return {
      updated_count: result.updatedCount,
      project_id: result.projectId,
    };
  });

  app.get<{ Params: { jobId: string } }>('/api/jobs/:jobId', async (request) => {
    const [detail, settings] = await Promise.all([
      deps.jobQueries.getJobDetail(request.params.jobId),
      deps.settings.getRuntimeSettings(),
    ]);
    return presentJobDetail(detail, settings);
  });

  app.get<{ Params: { jobId: string } }>(
    '/api/jobs/:jobId/workflow-progress',
    async (request) => {
      const settings = await deps.settings.getRuntimeSettings();
      const progress = await deps.jobExecution.getJobWorkflowProgress(
        request.params.jobId,
        settings,
      );
      return presentJobWorkflowProgress(progress);
    },
  );

  app.patch<{ Params: { jobId: string } }>('/api/jobs/:jobId/project', async (request) => {
    const body = assignJobProjectSchema.parse(request.body);
    const settings = await deps.settings.getRuntimeSettings();
    const detail = await deps.jobExecution.assignJobProject(request.params.jobId, body.project_id);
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

  app.post<{ Params: { jobId: string } }>('/api/jobs/:jobId/discard', async (request) => {
    const settings = await deps.settings.getRuntimeSettings();
    const detail = await deps.jobExecution.discardJob(request.params.jobId, settings);
    return presentJobDetail(detail, settings);
  });

  app.delete<{ Params: { jobId: string } }>('/api/jobs/:jobId', async (request, reply) => {
    await deps.jobExecution.deleteJob(request.params.jobId);
    reply.status(204).send();
  });

  app.post<{ Params: { jobId: string } }>(
    '/api/jobs/:jobId/next-steps',
    async (request, reply) => {
      const body = triggerNextStepsSchema.parse(request.body);
      const settings = await deps.settings.getRuntimeSettings();
      const result = await deps.jobExecution.triggerNextSteps({
        parentJobId: request.params.jobId,
        actionIds: body.action_ids,
        actionId: body.action_id,
        label: body.label,
        webhookUrl: body.webhook_url,
        inputs: body.inputs,
        editedArtifact: body.edited_artifact ? toDomainArtifact(body.edited_artifact) : null,
        saveBeforeRun: body.save_before_run,
        executionMode: body.execution_mode,
        settings,
      });
      return reply.status(201).send({
        parent: presentJobDetail(result.parent, settings),
        child_jobs: result.childJobs.map(presentJob),
      });
    },
  );

  app.post<{ Params: { jobId: string } }>(
    '/api/jobs/:jobId/follow-up',
    async (request, reply) => {
      const body = triggerNextStepsSchema.parse(request.body);
      const settings = await deps.settings.getRuntimeSettings();
      const result = await deps.jobExecution.triggerNextSteps({
        parentJobId: request.params.jobId,
        actionIds: body.action_ids,
        actionId: body.action_id,
        label: body.label,
        webhookUrl: body.webhook_url,
        inputs: body.inputs,
        editedArtifact: body.edited_artifact ? toDomainArtifact(body.edited_artifact) : null,
        saveBeforeRun: body.save_before_run,
        executionMode: body.execution_mode,
        settings,
      });
      const firstChild = result.childJobs[0];
      if (!firstChild) {
        return reply.status(500).send({ detail: 'No child job created' });
      }
      return reply.status(201).send(presentJob(firstChild));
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
