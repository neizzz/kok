import {
  mergeRuntimeSettings,
  resolveRuntimeSettings,
  type RuntimeSettings,
  type RuntimeSettingsDefaults,
  type RuntimeSettingsPatch,
} from '../../domain/entities/settings.js';
import { ExternalEngineError } from '../../domain/errors.js';
import type { SettingsRepository } from '../ports/repositories.js';
import type { Clock } from '../ports/system.js';
import type { StarterTemplateSource } from '../ports/templateSource.js';
import type {
  ExternalWorkflowRecord,
  WorkflowEngineGateway,
} from '../ports/workflowEngine.js';
import type { BlueprintUseCases } from './blueprints.js';

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  workflowCount: number | null;
}

export interface ImportedTemplateRecord {
  filename: string;
  workflowId: string | null;
  workflowName: string;
  status: 'already_exists' | 'imported' | 'error';
  error: string | null;
}

export interface ImportTemplatesOutcome {
  imported: ImportedTemplateRecord[];
  seededBlueprints: number;
  settings: RuntimeSettings;
}

export class SettingsUseCases {
  constructor(
    private readonly settingsRepo: SettingsRepository,
    private readonly defaults: RuntimeSettingsDefaults,
    private readonly workflowEngine: WorkflowEngineGateway,
    private readonly templateSource: StarterTemplateSource,
    private readonly blueprintUseCases: BlueprintUseCases,
    private readonly clock: Clock,
  ) {}

  async getRuntimeSettings(): Promise<RuntimeSettings> {
    const stored = await this.settingsRepo.getStored();
    return resolveRuntimeSettings(stored, this.defaults);
  }

  async updateRuntimeSettings(patch: RuntimeSettingsPatch): Promise<RuntimeSettings> {
    const current = await this.getRuntimeSettings();
    const updated = mergeRuntimeSettings(current, patch, this.clock.now());
    await this.settingsRepo.save(updated);
    return updated;
  }

  async testWorkflowEngineConnection(): Promise<ConnectionTestResult> {
    const settings = await this.getRuntimeSettings();
    try {
      const workflows = await this.workflowEngine.listWorkflows(settings);
      return {
        ok: true,
        message: 'n8n REST API 연결에 성공했습니다.',
        workflowCount: workflows.length,
      };
    } catch (err) {
      if (err instanceof ExternalEngineError) {
        return {
          ok: false,
          message: err.message,
          workflowCount: null,
        };
      }
      throw err;
    }
  }

  async listExternalWorkflows(): Promise<{
    workflows: ExternalWorkflowRecord[];
    settings: RuntimeSettings;
  }> {
    const settings = await this.getRuntimeSettings();
    const workflows = await this.workflowEngine.listWorkflows(settings);
    return { workflows, settings };
  }

  async setExternalWorkflowActive(
    workflowId: string,
    active: boolean,
  ): Promise<{ workflow: ExternalWorkflowRecord; settings: RuntimeSettings }> {
    const settings = await this.getRuntimeSettings();
    const workflow = await this.workflowEngine.setWorkflowActive(settings, workflowId, active);
    return { workflow, settings };
  }

  async importStarterTemplates(): Promise<ImportTemplatesOutcome> {
    const settings = await this.getRuntimeSettings();
    const templates = await this.templateSource.loadTemplates();

    const existingByName = new Map<string, string>();
    try {
      const workflows = await this.workflowEngine.listWorkflows(settings);
      for (const wf of workflows) {
        if (wf.name && wf.id) {
          existingByName.set(wf.name, wf.id);
        }
      }
    } catch (err) {
      if (err instanceof ExternalEngineError) {
        throw new ExternalEngineError(
          `n8n API 연결을 먼저 확인해주세요: ${err.message}`,
          err.statusCode,
        );
      }
      throw err;
    }

    const imported: ImportedTemplateRecord[] = [];
    let blogWorkflowId: string | null = null;
    let followupWorkflowId: string | null = null;

    for (const template of templates) {
      const workflowName =
        typeof template.content.name === 'string' && template.content.name
          ? template.content.name
          : template.stem;

      let workflowId: string | null = null;

      if (existingByName.has(workflowName)) {
        workflowId = existingByName.get(workflowName) ?? null;
        imported.push({
          filename: template.filename,
          workflowId,
          workflowName,
          status: 'already_exists',
          error: null,
        });
      } else {
        try {
          const created = await this.workflowEngine.createWorkflow(settings, template.content);
          workflowId = created.id;
          imported.push({
            filename: template.filename,
            workflowId,
            workflowName: created.name || workflowName,
            status: 'imported',
            error: null,
          });
        } catch (err) {
          if (err instanceof ExternalEngineError) {
            workflowId = null;
            imported.push({
              filename: template.filename,
              workflowId: null,
              workflowName,
              status: 'error',
              error: err.message,
            });
          } else {
            throw err;
          }
        }
      }

      if (template.filename.includes('blog-hitl') && workflowId) {
        blogWorkflowId = workflowId;
      } else if (template.filename.includes('followup') && workflowId) {
        followupWorkflowId = workflowId;
      }
    }

    const seededBlueprints = await this.blueprintUseCases.seedStarterBlueprints({
      blogWorkflowId,
      followupWorkflowId,
    });

    return { imported, seededBlueprints, settings };
  }

  async seedStarterBlueprint(): Promise<number> {
    return this.blueprintUseCases.seedStarterBlueprints();
  }
}
