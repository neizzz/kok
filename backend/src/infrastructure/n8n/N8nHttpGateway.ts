import type {
  ConnectionProbeResult,
  ExternalExecutionRecord,
  ExternalWorkflowSummary,
  ListExecutionsQuery,
  TriggerWebhookResult,
  WorkflowEngineGateway,
} from '../../application/ports/workflowEngine.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';
import {
  normalizeWebhookPath,
  type ExternalExecutionDetail,
  type ExternalNodeRunEntry,
  type ExternalWorkflowConnections,
  type ExternalWorkflowDefinition,
  type ExternalWorkflowNode,
  type ExternalWorkflowSettings,
} from '../../domain/entities/workflowProgress.js';
import { ExternalEngineError } from '../../domain/errors.js';
import { normalizeN8nUrl } from './urlUtils.js';

export type FetchFn = typeof fetch;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function extractErrorMessage(rawError: unknown): string | null {
  if (!rawError) return null;
  if (typeof rawError === 'string') return rawError.trim() || null;
  const obj = asRecord(rawError);
  if (!obj) return null;
  const parts = [obj.message, obj.description]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());
  return parts.length > 0 ? parts.join(' — ') : null;
}

function extractJobIdFromOutputBranch(branch: unknown): string | null {
  if (!Array.isArray(branch)) return null;
  for (const item of branch) {
    const itemObj = asRecord(item);
    const json = asRecord(itemObj?.json);
    if (!json) continue;
    const body = asRecord(json.body);
    const candidate = body?.job_id ?? json.job_id;
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

function parseWorkflowNode(raw: unknown): ExternalWorkflowNode | null {
  const obj = asRecord(raw);
  if (!obj) return null;
  const name = typeof obj.name === 'string' ? obj.name : '';
  const type = typeof obj.type === 'string' ? obj.type : '';
  if (!name) return null;

  const rawPos = Array.isArray(obj.position) ? obj.position : [0, 0];
  const x = typeof rawPos[0] === 'number' && Number.isFinite(rawPos[0]) ? rawPos[0] : 0;
  const y = typeof rawPos[1] === 'number' && Number.isFinite(rawPos[1]) ? rawPos[1] : 0;

  const params = asRecord(obj.parameters);
  const webhookPath =
    type.toLowerCase().endsWith('.webhook') && typeof params?.path === 'string'
      ? normalizeWebhookPath(params.path)
      : null;

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : name,
    name,
    type,
    position: [x, y],
    disabled: obj.disabled === true,
    onError: typeof obj.onError === 'string' ? obj.onError : undefined,
    webhookPath,
  };
}

function parseWorkflowDefinition(raw: Record<string, unknown>, fallbackId: string): ExternalWorkflowDefinition {
  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const nodes = rawNodes
    .map(parseWorkflowNode)
    .filter((n): n is ExternalWorkflowNode => n !== null);

  const rawSettings = asRecord(raw.settings) ?? {};
  const settings: ExternalWorkflowSettings = {
    saveExecutionProgress:
      typeof rawSettings.saveExecutionProgress === 'boolean'
        ? rawSettings.saveExecutionProgress
        : undefined,
    executionOrder:
      typeof rawSettings.executionOrder === 'string' ? rawSettings.executionOrder : undefined,
  };

  const connections = (asRecord(raw.connections) ?? {}) as ExternalWorkflowConnections;

  return {
    id: String(raw.id ?? fallbackId),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Workflow ${fallbackId}`,
    active: raw.active === true,
    nodes,
    connections,
    settings,
  };
}

function parseWorkflowSummary(raw: unknown): ExternalWorkflowSummary | null {
  const obj = asRecord(raw);
  if (!obj || obj.id === undefined || obj.id === null) return null;

  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const webhookPaths: string[] = [];
  for (const nodeRaw of rawNodes) {
    const node = parseWorkflowNode(nodeRaw);
    if (node?.webhookPath) {
      webhookPaths.push(node.webhookPath);
    }
  }

  return {
    id: String(obj.id),
    name: typeof obj.name === 'string' ? obj.name : String(obj.id),
    active: obj.active === true,
    webhookPaths,
  };
}

function parseExecutionDetail(raw: Record<string, unknown>, fallbackId?: string): ExternalExecutionDetail {
  const id = String(raw.id ?? fallbackId ?? '');
  const workflowData = asRecord(raw.workflowData);
  const rawWorkflowId = raw.workflowId ?? workflowData?.id ?? null;
  const workflowId = rawWorkflowId !== null && rawWorkflowId !== undefined ? String(rawWorkflowId) : null;
  const finished = raw.finished === true;
  const status =
    typeof raw.status === 'string' && raw.status.trim()
      ? raw.status.trim()
      : finished
        ? 'success'
        : 'running';

  const startedAt = typeof raw.startedAt === 'string' ? raw.startedAt : null;
  const stoppedAt = typeof raw.stoppedAt === 'string' ? raw.stoppedAt : null;

  const dataObj = asRecord(raw.data);
  const resultData = asRecord(dataObj?.resultData);
  const executionData = asRecord(dataObj?.executionData);

  const lastNodeExecuted =
    typeof resultData?.lastNodeExecuted === 'string' && resultData.lastNodeExecuted.trim()
      ? resultData.lastNodeExecuted
      : null;

  const runData: Record<string, ExternalNodeRunEntry[]> = {};
  let triggerJobId: string | null = null;

  const rawRunData = asRecord(resultData?.runData);
  if (rawRunData) {
    for (const [nodeName, rawEntries] of Object.entries(rawRunData)) {
      if (!Array.isArray(rawEntries)) continue;
      const parsedEntries: ExternalNodeRunEntry[] = [];
      for (const entryRaw of rawEntries) {
        const entry = asRecord(entryRaw);
        if (!entry) continue;

        const entryData = asRecord(entry.data);
        const mainOutputs = Array.isArray(entryData?.main) ? entryData.main : null;
        let nonEmptyOutputIndices: number[] | null = null;

        if (mainOutputs) {
          nonEmptyOutputIndices = [];
          for (let i = 0; i < mainOutputs.length; i += 1) {
            const branch = mainOutputs[i];
            if (Array.isArray(branch) && branch.length > 0) {
              nonEmptyOutputIndices.push(i);
              if (!triggerJobId) {
                triggerJobId = extractJobIdFromOutputBranch(branch);
              }
            }
          }
        }

        parsedEntries.push({
          startTime: typeof entry.startTime === 'number' ? entry.startTime : null,
          executionTime: typeof entry.executionTime === 'number' ? entry.executionTime : null,
          executionStatus:
            typeof entry.executionStatus === 'string' ? entry.executionStatus : null,
          errorMessage: extractErrorMessage(entry.error),
          nonEmptyOutputIndices,
        });
      }
      if (parsedEntries.length > 0) {
        runData[nodeName] = parsedEntries;
      }
    }
  }

  const nodeExecutionStack: string[] = [];
  if (Array.isArray(executionData?.nodeExecutionStack)) {
    for (const stackEntryRaw of executionData.nodeExecutionStack) {
      const stackEntry = asRecord(stackEntryRaw);
      const nodeObj = asRecord(stackEntry?.node);
      const name = typeof nodeObj?.name === 'string' ? nodeObj.name : null;
      if (name && !nodeExecutionStack.includes(name)) {
        nodeExecutionStack.push(name);
      }
    }
  }

  return {
    id,
    workflowId,
    status,
    finished,
    startedAt,
    stoppedAt,
    lastNodeExecuted,
    runData,
    nodeExecutionStack,
    triggerJobId,
  };
}

export class N8nHttpGateway implements WorkflowEngineGateway {
  private readonly workflowListCache = new Map<string, CacheEntry<ExternalWorkflowSummary[]>>();
  private readonly workflowDetailCache = new Map<string, CacheEntry<ExternalWorkflowDefinition>>();

  constructor(
    private readonly fetchFn: FetchFn = fetch,
    private readonly timeoutMs: number = 20_000,
    private readonly workflowCacheTtlMs: number = 30_000,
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

  async listWorkflows(settings: RuntimeSettings): Promise<ExternalWorkflowSummary[]> {
    const cacheKey = `${settings.n8nBaseUrl}::${settings.n8nApiKey ? 'auth' : 'anon'}`;
    const now = Date.now();
    const cached = this.workflowListCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    const url = `${settings.n8nBaseUrl}/api/v1/workflows?limit=250`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      'Cannot fetch n8n workflows',
      'n8n API error',
    );
    const body = (await resp.json()) as { data?: unknown[] };
    const list = Array.isArray(body?.data) ? body.data : [];
    const parsed = list
      .map(parseWorkflowSummary)
      .filter((item): item is ExternalWorkflowSummary => item !== null);

    if (this.workflowCacheTtlMs > 0) {
      this.workflowListCache.set(cacheKey, {
        expiresAt: now + this.workflowCacheTtlMs,
        value: parsed,
      });
    }
    return parsed;
  }

  async getWorkflow(
    settings: RuntimeSettings,
    workflowId: string,
  ): Promise<ExternalWorkflowDefinition> {
    const cacheKey = `${settings.n8nBaseUrl}::${workflowId}`;
    const now = Date.now();
    const cached = this.workflowDetailCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    const url = `${settings.n8nBaseUrl}/api/v1/workflows/${encodeURIComponent(workflowId)}`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      `Cannot fetch workflow ${workflowId}`,
      'n8n API error',
    );
    const raw = (await resp.json()) as Record<string, unknown>;
    const parsed = parseWorkflowDefinition(raw, workflowId);

    if (this.workflowCacheTtlMs > 0) {
      this.workflowDetailCache.set(cacheKey, {
        expiresAt: now + this.workflowCacheTtlMs,
        value: parsed,
      });
    }
    return parsed;
  }

  async getExecutionDetail(
    settings: RuntimeSettings,
    executionId: string,
  ): Promise<ExternalExecutionDetail> {
    const url = `${settings.n8nBaseUrl}/api/v1/executions/${encodeURIComponent(executionId)}?includeData=true`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      `Cannot fetch execution detail ${executionId}`,
      'n8n API error',
    );
    const raw = (await resp.json()) as Record<string, unknown>;
    return parseExecutionDetail(raw, executionId);
  }

  async listExecutions(
    settings: RuntimeSettings,
    query: ListExecutionsQuery = {},
  ): Promise<ExternalExecutionDetail[]> {
    const params = new URLSearchParams();
    if (query.workflowId) params.set('workflowId', query.workflowId);
    if (query.status) params.set('status', query.status);
    if (query.limit) params.set('limit', String(query.limit));
    if (query.includeData !== false) params.set('includeData', 'true');

    const qs = params.toString();
    const url = `${settings.n8nBaseUrl}/api/v1/executions${qs ? `?${qs}` : ''}`;
    const resp = await this.request(
      url,
      { method: 'GET', headers: this.apiHeaders(settings) },
      'Cannot fetch n8n executions',
      'n8n API error',
    );
    const body = (await resp.json()) as { data?: unknown[] };
    const list = Array.isArray(body?.data) ? body.data : [];
    return list
      .map((item) => asRecord(item))
      .filter((item): item is Record<string, unknown> => item !== null)
      .map((item) => parseExecutionDetail(item));
  }
}
