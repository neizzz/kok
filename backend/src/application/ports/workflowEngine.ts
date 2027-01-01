import type { RuntimeSettings } from '../../domain/entities/settings.js';
import type {
  ExternalExecutionDetail,
  ExternalWorkflowDefinition,
} from '../../domain/entities/workflowProgress.js';

export interface ExternalExecutionRecord {
  id: string;
  status: string;
}

export interface ExternalWorkflowSummary {
  id: string;
  name: string;
  active: boolean;
  webhookPaths: string[];
}

export interface ListExecutionsQuery {
  workflowId?: string;
  status?: string;
  limit?: number;
  includeData?: boolean;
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

  listWorkflows(settings: RuntimeSettings): Promise<ExternalWorkflowSummary[]>;

  getWorkflow(
    settings: RuntimeSettings,
    workflowId: string,
  ): Promise<ExternalWorkflowDefinition>;

  getExecutionDetail(
    settings: RuntimeSettings,
    executionId: string,
  ): Promise<ExternalExecutionDetail>;

  listExecutions(
    settings: RuntimeSettings,
    query?: ListExecutionsQuery,
  ): Promise<ExternalExecutionDetail[]>;
}
