import type { FastifyInstance } from 'fastify';
import type { BlueprintUseCases } from '../../../application/useCases/blueprints.js';
import type { SettingsUseCases } from '../../../application/useCases/settings.js';
import { presentBlueprint } from '../presenters.js';
import {
  blueprintCreateSchema,
  blueprintUpdateSchema,
  cloneWorkflowSchema,
  toDomainFollowUpAction,
  toDomainInputField,
} from '../schemas.js';

export interface BlueprintRoutesDeps {
  blueprints: BlueprintUseCases;
  settings: SettingsUseCases;
}

export function registerBlueprintRoutes(app: FastifyInstance, deps: BlueprintRoutesDeps): void {
  app.get('/api/blueprints', async () => {
    const [list, settings] = await Promise.all([
      deps.blueprints.listBlueprints(),
      deps.settings.getRuntimeSettings(),
    ]);
    return list.map((bp) => presentBlueprint(bp, settings));
  });

  app.post('/api/blueprints', async (request, reply) => {
    const body = blueprintCreateSchema.parse(request.body);
    const [created, settings] = await Promise.all([
      deps.blueprints.createBlueprint({
        name: body.name,
        slug: body.slug,
        description: body.description,
        category: body.category,
        n8nWorkflowId: body.n8n_workflow_id,
        n8nWorkflowName: body.n8n_workflow_name,
        triggerWebhookUrl: body.trigger_webhook_url,
        inputSchema: body.input_schema.map(toDomainInputField),
        followUpActions: body.follow_up_actions.map(toDomainFollowUpAction),
      }),
      deps.settings.getRuntimeSettings(),
    ]);
    return reply.status(201).send(presentBlueprint(created, settings));
  });

  app.get<{ Params: { blueprintId: string } }>(
    '/api/blueprints/:blueprintId',
    async (request) => {
      const [bp, settings] = await Promise.all([
        deps.blueprints.getBlueprint(request.params.blueprintId),
        deps.settings.getRuntimeSettings(),
      ]);
      return presentBlueprint(bp, settings);
    },
  );

  app.patch<{ Params: { blueprintId: string } }>(
    '/api/blueprints/:blueprintId',
    async (request) => {
      const body = blueprintUpdateSchema.parse(request.body);
      const [updated, settings] = await Promise.all([
        deps.blueprints.updateBlueprint(request.params.blueprintId, {
          name: body.name,
          description: body.description,
          category: body.category,
          n8nWorkflowId: body.n8n_workflow_id,
          n8nWorkflowName: body.n8n_workflow_name,
          triggerWebhookUrl: body.trigger_webhook_url,
          inputSchema: body.input_schema?.map(toDomainInputField),
          followUpActions: body.follow_up_actions?.map(toDomainFollowUpAction),
        }),
        deps.settings.getRuntimeSettings(),
      ]);
      return presentBlueprint(updated, settings);
    },
  );

  app.delete<{ Params: { blueprintId: string } }>(
    '/api/blueprints/:blueprintId',
    async (request, reply) => {
      await deps.blueprints.deleteBlueprint(request.params.blueprintId);
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { blueprintId: string } }>(
    '/api/blueprints/:blueprintId/clone-workflow',
    async (request) => {
      const body = cloneWorkflowSchema.parse(request.body ?? {});
      const settings = await deps.settings.getRuntimeSettings();
      const updated = await deps.blueprints.cloneBlueprintWorkflow({
        blueprintId: request.params.blueprintId,
        newWorkflowName: body.new_workflow_name,
        activate: body.activate,
        settings,
      });
      return presentBlueprint(updated, settings);
    },
  );
}
