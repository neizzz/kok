import type { FastifyInstance } from 'fastify';
import type { SettingsUseCases } from '../../../application/useCases/settings.js';
import { presentConnectionTest, presentSettings } from '../presenters.js';
import { settingsUpdateSchema } from '../schemas.js';

export interface SettingsRoutesDeps {
  settings: SettingsUseCases;
}

export function registerSettingsRoutes(app: FastifyInstance, deps: SettingsRoutesDeps): void {
  app.get('/api/settings', async () => {
    const current = await deps.settings.getRuntimeSettings();
    return presentSettings(current);
  });

  app.put('/api/settings', async (request) => {
    const body = settingsUpdateSchema.parse(request.body);
    const updated = await deps.settings.updateRuntimeSettings({
      n8nBaseUrl: body.n8n_base_url,
      n8nPublicUrl: body.n8n_public_url,
      n8nApiKey: body.n8n_api_key,
      webhookSecret: body.webhook_secret,
      callbackBaseUrl: body.callback_base_url,
    });
    return presentSettings(updated);
  });

  app.post('/api/settings/test-n8n', async () => {
    const result = await deps.settings.testWorkflowEngineConnection();
    return presentConnectionTest(result);
  });
}
