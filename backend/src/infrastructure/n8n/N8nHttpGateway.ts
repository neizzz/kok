import type {
  ExternalExecutionRecord,
  ExternalWorkflowRecord,
  TriggerWebhookResult,
  WorkflowEngineGateway,
} from '../../application/ports/workflowEngine.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';
import { ExternalEngineError } from '../../domain/errors.js';
import {
  extractWebhookPaths,
  normalizeN8nUrl,
  sanitizeWorkflowPayload,
} from './urlUtils.js';

export type FetchFn = typeof fetch;

export class N8nHttpGateway implements WorkflowEngineGateway {
  constructor(
    private readonly fetchFn: FetchFn = fetch,
    private readonly timeoutMs: number = 20_000,
  ) {}

  private apiHeaders(settings: RuntimeSettings, withJsonBody = false): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (withJsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (settings.n8nApiKey) {
      headers['X-N8N-API-KEY'] = settings.n8nApiKey;
    }
    return headers;
  }

  private async request(
    url: string,
    init: RequestInit,
    networkErrorPrefix: string,
    httpErrorPrefix: string,
  ): Promise<Response> {
    let resp: Response;
    try {
      resp = await this.fetchFn(url, {
        ...init,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ExternalEngineError(`${networkErrorPrefix} (${url}): ${msg}`);
    }

    if (resp.status >= 400) {
      const text = await resp.text();
      throw new ExternalEngineError(
        `${httpErrorPrefix} ${resp.status}: ${text.slice(0, 300)}`,
        resp.status,
      );
    }

    return resp;
  }

  private async parseLenientJson(resp: Response): Promise<Record<string, unknown>> {
    const text = await resp.text();
    if (!text) return {};
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return { data: parsed };
    } catch {
      return { message: text };
    }
  }

  private mapWorkflow(raw: Record<string, unknown>): ExternalWorkflowRecord {
    const id = String(raw.id ?? '');
    return {
      id,
      name: typeof raw.name === 'string' && raw.name ? raw.name : `Workflow ${id}`,
      active: Boolean(raw.active ?? false),
      webhookPaths: extractWebhookPaths(raw),
    };
  }

  async triggerWebhook(
    settings: RuntimeSettings,
    webhookUrl: string,
    payload: Record<string, unknown>,
  ): Promise<TriggerWebhookResult> {
    const resolvedUrl = normalizeN8nUrl(
      webhookUrl,
      settings.n8nBaseUrl,
      settings.n8nPublicUrl,
    );
    const resp = await this.request(
      resolvedUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'Failed to call n8n webhook',
      'n8n webhook returned',
    );
    const data = await this.parseLenientJson(resp);
    const rawExecId = data.executionId ?? data.n8n_execution_id;
    return {
      executionId: rawExecId ? String(rawExecId) : null,
      raw: data,
    };
  }

  async resumeWaitNode(
    settings: RuntimeSettings,
    resumeUrl: string,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const resolvedUrl = normalizeN8nUrl(
      resumeUrl,
      settings.n8nBaseUrl,
      settings.n8nPublicUrl,
    );
    const resp = await this.request(
      resolvedUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'Failed to resume n8n Wait node',
      'n8n resumeUrl returned',
    );
    return this.parseLenientJson(resp);
  }

  async listWorkflows(settings: RuntimeSettings): Promise<ExternalWorkflowRecord[]> {
    const url = `${settings.n8nBaseUrl}/api/v1/workflows`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      'Cannot reach n8n API',
      'n8n API error',
    );
    const body = (await resp.json()) as { data?: Record<string, unknown>[] };
    const list = Array.isArray(body?.data) ? body.data : [];
    return list.map((wf) => this.mapWorkflow(wf));
  }

  private async getWorkflowRaw(
    settings: RuntimeSettings,
    workflowId: string,
  ): Promise<Record<string, unknown>> {
    const url = `${settings.n8nBaseUrl}/api/v1/workflows/${workflowId}`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      `Cannot fetch workflow ${workflowId}`,
      'n8n API error',
    );
    return (await resp.json()) as Record<string, unknown>;
  }

  private async createWorkflowRaw(
    settings: RuntimeSettings,
    workflowJson: Record<string, unknown>,
    nameOverride?: string | null,
  ): Promise<Record<string, unknown>> {
    const url = `${settings.n8nBaseUrl}/api/v1/workflows`;
    const payload = sanitizeWorkflowPayload(workflowJson, nameOverride);
    const resp = await this.request(
      url,
      {
        method: 'POST',
        headers: this.apiHeaders(settings, true),
        body: JSON.stringify(payload),
      },
      'Cannot create workflow in n8n',
      'n8n API error',
    );
    return (await resp.json()) as Record<string, unknown>;
  }

  private async setWorkflowActiveRaw(
    settings: RuntimeSettings,
    workflowId: string,
    active: boolean,
  ): Promise<Record<string, unknown>> {
    const action = active ? 'activate' : 'deactivate';
    const url = `${settings.n8nBaseUrl}/api/v1/workflows/${workflowId}/${action}`;
    const resp = await this.request(
      url,
      { method: 'POST', headers: this.apiHeaders(settings) },
      `Cannot ${action} workflow ${workflowId}`,
      'n8n API error',
    );
    return (await resp.json()) as Record<string, unknown>;
  }

  async createWorkflow(
    settings: RuntimeSettings,
    workflowJson: Record<string, unknown>,
    nameOverride?: string | null,
  ): Promise<ExternalWorkflowRecord> {
    const created = await this.createWorkflowRaw(settings, workflowJson, nameOverride);
    return this.mapWorkflow(created);
  }

  async cloneWorkflow(
    settings: RuntimeSettings,
    sourceWorkflowId: string,
    newName: string,
    activate: boolean,
  ): Promise<ExternalWorkflowRecord> {
    const source = await this.getWorkflowRaw(settings, sourceWorkflowId);
    let cloned = await this.createWorkflowRaw(settings, source, newName);
    if (activate && cloned.id) {
      cloned = await this.setWorkflowActiveRaw(settings, String(cloned.id), true);
    }
    return this.mapWorkflow(cloned);
  }

  async setWorkflowActive(
    settings: RuntimeSettings,
    workflowId: string,
    active: boolean,
  ): Promise<ExternalWorkflowRecord> {
    const updated = await this.setWorkflowActiveRaw(settings, workflowId, active);
    return this.mapWorkflow(updated);
  }

  async getExecution(
    settings: RuntimeSettings,
    executionId: string,
  ): Promise<ExternalExecutionRecord> {
    const url = `${settings.n8nBaseUrl}/api/v1/executions/${executionId}`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      `Cannot fetch execution ${executionId}`,
      'n8n API error',
    );
    const data = (await resp.json()) as Record<string, unknown>;
    return {
      id: String(data.id ?? executionId),
      status: String(data.status ?? ''),
    };
  }
}
