import {
  Blueprint,
  buildStarterBlogBlueprintProps,
  slugify,
  STARTER_BLOG_BLUEPRINT_SLUG,
  STARTER_BLOG_WORKFLOW_NAME,
  type BlueprintUpdatePatch,
  type FollowUpActionDef,
  type InputFieldDef,
} from '../../domain/entities/blueprint.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';
import { NotFoundError } from '../../domain/errors.js';
import type { BlueprintRepository } from '../ports/repositories.js';
import type { Clock, IdGenerator } from '../ports/system.js';
import type { WorkflowEngineGateway } from '../ports/workflowEngine.js';

export interface CreateBlueprintInput {
  name: string;
  slug?: string | null;
  description: string;
  category: string;
  n8nWorkflowId: string | null;
  n8nWorkflowName: string | null;
  triggerWebhookUrl: string;
  inputSchema: InputFieldDef[];
  followUpActions: FollowUpActionDef[];
}

export interface CloneBlueprintWorkflowInput {
  blueprintId: string;
  newWorkflowName: string | null;
  activate: boolean;
  settings: RuntimeSettings;
}

export class BlueprintUseCases {
  constructor(
    private readonly blueprintRepo: BlueprintRepository,
    private readonly workflowEngine: WorkflowEngineGateway,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
  ) {}

  async listBlueprints(): Promise<Blueprint[]> {
    return this.blueprintRepo.list(200);
  }

  async getBlueprint(blueprintId: string): Promise<Blueprint> {
    const bp = await this.blueprintRepo.findById(blueprintId);
    if (!bp) {
      throw new NotFoundError(`Blueprint '${blueprintId}' not found`);
    }
    return bp;
  }

  async createBlueprint(input: CreateBlueprintInput): Promise<Blueprint> {
    const now = this.clock.now();
    const baseSlug = slugify(input.slug || input.name, this.idGen.shortHex(6));
    let slug = baseSlug;
    if (await this.blueprintRepo.findBySlug(slug)) {
      slug = `${baseSlug}-${this.idGen.shortHex(4)}`;
    }

    const blueprint = new Blueprint({
      id: this.idGen.nextId(),
      name: input.name,
      slug,
      description: input.description,
      category: input.category,
      n8nWorkflowId: input.n8nWorkflowId,
      n8nWorkflowName: input.n8nWorkflowName,
      triggerWebhookUrl: input.triggerWebhookUrl,
      inputSchema: input.inputSchema,
      followUpActions: input.followUpActions,
      createdAt: now,
      updatedAt: now,
    });

    await this.blueprintRepo.insert(blueprint);
    return blueprint;
  }

  async updateBlueprint(blueprintId: string, patch: BlueprintUpdatePatch): Promise<Blueprint> {
    const existing = await this.getBlueprint(blueprintId);
    const updated = existing.withUpdates(patch, this.clock.now());
    await this.blueprintRepo.update(updated);
    return updated;
  }

  async deleteBlueprint(blueprintId: string): Promise<void> {
    const deleted = await this.blueprintRepo.delete(blueprintId);
    if (!deleted) {
      throw new NotFoundError(`Blueprint '${blueprintId}' not found`);
    }
  }

  async cloneBlueprintWorkflow(input: CloneBlueprintWorkflowInput): Promise<Blueprint> {
    const bp = await this.getBlueprint(input.blueprintId);
    const sourceWorkflowId = bp.requireLinkedWorkflowId();
    const targetName = input.newWorkflowName || `${bp.name} (Custom)`;

    const cloned = await this.workflowEngine.cloneWorkflow(
      input.settings,
      sourceWorkflowId,
      targetName,
      input.activate,
    );

    const updated = bp.linkClonedWorkflow(
      cloned.id,
      cloned.name || targetName,
      cloned.webhookPaths,
      this.clock.now(),
    );
    await this.blueprintRepo.update(updated);
    return updated;
  }

  async seedStarterBlueprints(params?: {
    blogWorkflowId?: string | null;
    followupWorkflowId?: string | null;
  }): Promise<number> {
    const blogWorkflowId = params?.blogWorkflowId ?? null;
    const followupWorkflowId = params?.followupWorkflowId ?? null;

    const existing = await this.blueprintRepo.findBySlug(STARTER_BLOG_BLUEPRINT_SLUG);
    if (existing) {
      if (blogWorkflowId && !existing.n8nWorkflowId) {
        const linked = existing.withUpdates(
          {
            n8nWorkflowId: blogWorkflowId,
            n8nWorkflowName: STARTER_BLOG_WORKFLOW_NAME,
          },
          this.clock.now(),
        );
        await this.blueprintRepo.update(linked);
      }
      return 0;
    }

    const blueprint = new Blueprint(
      buildStarterBlogBlueprintProps({
        id: this.idGen.nextId(),
        blogWorkflowId,
        followupWorkflowId,
        now: this.clock.now(),
      }),
    );
    await this.blueprintRepo.insert(blueprint);
    return 1;
  }
}
