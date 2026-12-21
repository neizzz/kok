import type { BlueprintGateway } from '../../application/ports/gateways.ts';
import type { Blueprint, BlueprintInput } from '../../domain/entities/blueprint.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpBlueprintGateway implements BlueprintGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  listBlueprints(): Promise<Blueprint[]> {
    return this.http.request<Blueprint[]>('/api/blueprints');
  }

  createBlueprint(data: BlueprintInput): Promise<Blueprint> {
    return this.http.request<Blueprint>('/api/blueprints', {
      method: 'POST',
      body: data,
    });
  }

  updateBlueprint(id: string, data: Partial<BlueprintInput>): Promise<Blueprint> {
    return this.http.request<Blueprint>(`/api/blueprints/${id}`, {
      method: 'PATCH',
      body: data,
    });
  }

  deleteBlueprint(id: string): Promise<void> {
    return this.http.request<void>(`/api/blueprints/${id}`, {
      method: 'DELETE',
    });
  }

  cloneBlueprintWorkflow(id: string, newWorkflowName?: string): Promise<Blueprint> {
    return this.http.request<Blueprint>(`/api/blueprints/${id}/clone-workflow`, {
      method: 'POST',
      body: { new_workflow_name: newWorkflowName || null, activate: false },
    });
  }

  seedStarterBlueprint(): Promise<{ seeded_blueprints: number }> {
    return this.http.request<{ seeded_blueprints: number }>(
      '/api/settings/seed-starter-blueprint',
      { method: 'POST' },
    );
  }
}
