import {
  normalizeBlueprintInput,
  type Blueprint,
  type BlueprintInput,
} from '../../domain/entities/blueprint.ts';
import type { BlueprintGateway } from '../ports/gateways.ts';

export class BlueprintUseCases {
  private readonly blueprintGateway: BlueprintGateway;

  constructor(blueprintGateway: BlueprintGateway) {
    this.blueprintGateway = blueprintGateway;
  }

  list(): Promise<Blueprint[]> {
    return this.blueprintGateway.listBlueprints();
  }

  save(existingId: string | null, draft: BlueprintInput): Promise<Blueprint> {
    const normalized = normalizeBlueprintInput(draft);
    if (existingId) {
      return this.blueprintGateway.updateBlueprint(existingId, normalized);
    }
    return this.blueprintGateway.createBlueprint(normalized);
  }

  remove(id: string): Promise<void> {
    return this.blueprintGateway.deleteBlueprint(id);
  }

  cloneWorkflow(id: string, customName?: string): Promise<Blueprint> {
    const trimmed = customName?.trim() || undefined;
    return this.blueprintGateway.cloneBlueprintWorkflow(id, trimmed);
  }

  seedStarter(): Promise<{ seeded_blueprints: number }> {
    return this.blueprintGateway.seedStarterBlueprint();
  }
}
