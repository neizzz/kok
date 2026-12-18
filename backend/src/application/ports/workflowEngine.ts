import type { RuntimeSettings } from '../../domain/entities/settings.js';

export interface ExternalWorkflowRecord {
  id: string;
  name: string;
  active: boolean;
  webhookPaths: string[];
}

export interface ExternalExecutionRecord {
  id: string;
  status: string;
}

export interface TriggerWebhookResult {
  executionId: string | null;
  raw: Record<string, unknown>;
}

export interface WorkflowEngineGateway {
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

  listWorkflows(settings: RuntimeSettings): Promise<ExternalWorkflowRecord[]>;

  createWorkflow(
    settings: RuntimeSettings,
    workflowJson: Record<string, unknown>,
    nameOverride?: string | null,
  ): Promise<ExternalWorkflowRecord>;

  cloneWorkflow(
    settings: RuntimeSettings,
    sourceWorkflowId: string,
    newName: string,
    activate: boolean,
  ): Promise<ExternalWorkflowRecord>;

  setWorkflowActive(
    settings: RuntimeSettings,
    workflowId: string,
    active: boolean,
  ): Promise<ExternalWorkflowRecord>;

  getExecution(
    settings: RuntimeSettings,
    executionId: string,
  ): Promise<ExternalExecutionRecord>;
}
