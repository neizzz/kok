import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import type { AssetUseCases } from '../../application/useCases/assets.js';
import type { AuthUseCases } from '../../application/useCases/auth.js';
import type { HoloboxUseCases } from '../../application/useCases/holobox.js';
import type {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from '../../application/useCases/jobs.js';
import type { ProjectUseCases } from '../../application/useCases/projects.js';
import type { SettingsUseCases } from '../../application/useCases/settings.js';
import { httpErrorHandler } from './errorHandler.js';
import { registerAssetRoutes } from './routes/assets.js';
import { registerAuthRoutes, registerZeroTrustGuard } from './routes/auth.js';
import { registerHoloboxRoutes } from './routes/holobox.js';
import { registerJobRoutes } from './routes/jobs.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerSettingsRoutes } from './routes/settings.js';
import { registerWebhookRoutes } from './routes/webhooks.js';

export interface HttpServerDeps {
  corsOrigins: string[];
  assets: AssetUseCases;
  auth: AuthUseCases;
  holobox: HoloboxUseCases;
  jobQueries: JobQueryUseCases;
  jobExecution: JobExecutionUseCases;
  jobHitl: JobHitlUseCases;
  projects: ProjectUseCases;
  settings: SettingsUseCases;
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

  registerZeroTrustGuard(app, deps.auth);

  app.get('/health', async () => ({ status: 'ok' }));

  registerAuthRoutes(app, deps.auth);
  registerJobRoutes(app, {
    jobQueries: deps.jobQueries,
    jobExecution: deps.jobExecution,
    jobHitl: deps.jobHitl,
    settings: deps.settings,
  });
  registerProjectRoutes(app, {
    projects: deps.projects,
  });
  registerAssetRoutes(app, {
    assets: deps.assets,
  });
  registerHoloboxRoutes(app, {
    holobox: deps.holobox,
  });
  registerWebhookRoutes(app, {
    jobHitl: deps.jobHitl,
    jobExecution: deps.jobExecution,
    settings: deps.settings,
  });
  registerSettingsRoutes(app, {
    settings: deps.settings,
  });

  return app;
}
