import type { RuntimeSettings } from '../../domain/entities/settings.js';

export interface ExternalExecutionRecord {
  id: string;
  status: string;
}

export interface TriggerWebhookResult {
  executionId: string | null;
  raw: Record<string, unknown>;
}

export interface ConnectionProbeResult {
  workflowCount: number;
}

export interface WorkflowEngineGateway {
  testConnection(settings: RuntimeSettings): Promise<ConnectionProbeResult>;

  triggerWebhook(
    settings: RuntimeSettings,
    webhookUrl: string,
    payload: Record<string, unknown>,
  ): Promise<TriggerWebhookResult>;

  resumeWaitNode(
    settings: RuntimeSettings,
    resumeUrl: string,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;

  getExecution(
    settings: RuntimeSettings,
    executionId: string,
  ): Promise<ExternalExecutionRecord>;
}
