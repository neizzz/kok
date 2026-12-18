import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import type { BlueprintUseCases } from '../../application/useCases/blueprints.js';
import type {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from '../../application/useCases/jobs.js';
import type { ScheduleUseCases } from '../../application/useCases/schedules.js';
import type { SettingsUseCases } from '../../application/useCases/settings.js';
import { httpErrorHandler } from './errorHandler.js';
import { registerBlueprintRoutes } from './routes/blueprints.js';
import { registerJobRoutes } from './routes/jobs.js';
import { registerScheduleRoutes } from './routes/schedules.js';
import { registerSettingsRoutes } from './routes/settings.js';
import { registerWebhookRoutes } from './routes/webhooks.js';

export interface HttpServerDeps {
  corsOrigins: string[];
  blueprints: BlueprintUseCases;
  jobQueries: JobQueryUseCases;
  jobExecution: JobExecutionUseCases;
  jobHitl: JobHitlUseCases;
  settings: SettingsUseCases;
  schedules: ScheduleUseCases;
}

export async function createHttpServer(deps: HttpServerDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const raw = typeof body === 'string' ? body.trim() : body.toString('utf8').trim();
    if (!raw) {
      done(null, undefined);
      return;
    }
    try {
      done(null, JSON.parse(raw));
    } catch (err) {
      const parseErr = err instanceof Error ? err : new Error('Invalid JSON payload');
      (parseErr as Error & { statusCode?: number }).statusCode = 400;
      done(parseErr, undefined);
    }
  });

  await app.register(cors, {
    origin: deps.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.setErrorHandler(httpErrorHandler);

  app.get('/health', async () => ({ status: 'ok' }));

  registerBlueprintRoutes(app, {
    blueprints: deps.blueprints,
    settings: deps.settings,
  });
  registerJobRoutes(app, {
    jobQueries: deps.jobQueries,
    jobExecution: deps.jobExecution,
    jobHitl: deps.jobHitl,
    settings: deps.settings,
  });
  registerWebhookRoutes(app, {
    jobHitl: deps.jobHitl,
    settings: deps.settings,
  });
  registerSettingsRoutes(app, {
    settings: deps.settings,
  });
  registerScheduleRoutes(app, {
    schedules: deps.schedules,
  });

  return app;
}
