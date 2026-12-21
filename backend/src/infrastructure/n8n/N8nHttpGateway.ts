import type {
  ConnectionProbeResult,
  ExternalExecutionRecord,
  TriggerWebhookResult,
  WorkflowEngineGateway,
} from '../../application/ports/workflowEngine.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';
import { ExternalEngineError } from '../../domain/errors.js';
import { normalizeN8nUrl } from './urlUtils.js';

export type FetchFn = typeof fetch;

export class N8nHttpGateway implements WorkflowEngineGateway {
  constructor(
    private readonly fetchFn: FetchFn = fetch,
    private readonly timeoutMs: number = 20_000,
  ) {}

  private apiHeaders(settings: RuntimeSettings): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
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

  async testConnection(settings: RuntimeSettings): Promise<ConnectionProbeResult> {
    const url = `${settings.n8nBaseUrl}/api/v1/workflows`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      'Cannot reach n8n API',
      'n8n API error',
    );
    const body = (await resp.json()) as { data?: unknown[] };
    const list = Array.isArray(body?.data) ? body.data : [];
    return { workflowCount: list.length };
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
