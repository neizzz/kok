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
import type { WorkflowEngineGateway } from '../ports/workflowEngine.js';

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  workflowCount: number | null;
}

export class SettingsUseCases {
  constructor(
    private readonly settingsRepo: SettingsRepository,
    private readonly defaults: RuntimeSettingsDefaults,
    private readonly workflowEngine: WorkflowEngineGateway,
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
      const probe = await this.workflowEngine.testConnection(settings);
      return {
        ok: true,
        message: 'n8n REST API 연결에 성공했습니다.',
        workflowCount: probe.workflowCount,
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
}
