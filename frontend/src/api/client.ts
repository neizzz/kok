import type {
  Blueprint,
  BlueprintInput,
  DecisionPayload,
  ImportTemplatesResult,
  Job,
  JobDetail,
  JobStats,
  N8nTestResult,
  N8nWorkflowSummary,
  RuntimeSettings,
} from '../types/domain';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:24200').replace(/\/$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || JSON.stringify(data);
    } catch {
      const text = await res.text();
      if (text) detail = text;
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Blueprints
  listBlueprints: () => request<Blueprint[]>('/api/blueprints'),
  createBlueprint: (data: BlueprintInput) =>
    request<Blueprint>('/api/blueprints', { method: 'POST', body: JSON.stringify(data) }),
  updateBlueprint: (id: string, data: Partial<BlueprintInput>) =>
    request<Blueprint>(`/api/blueprints/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteBlueprint: (id: string) =>
    request<void>(`/api/blueprints/${id}`, { method: 'DELETE' }),
  cloneBlueprintWorkflow: (id: string, newWorkflowName?: string) =>
    request<Blueprint>(`/api/blueprints/${id}/clone-workflow`, {
      method: 'POST',
      body: JSON.stringify({ new_workflow_name: newWorkflowName || null, activate: false }),
    }),

  // Jobs
  getJobStats: () => request<JobStats>('/api/jobs/stats'),
  listJobs: (params?: { status?: string; blueprint_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.blueprint_id) qs.set('blueprint_id', params.blueprint_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<Job[]>(`/api/jobs${suffix}`);
  },
  createJob: (data: { blueprint_id: string; title?: string; inputs: Record<string, unknown> }) =>
    request<Job>('/api/jobs', { method: 'POST', body: JSON.stringify(data) }),
  getJobDetail: (id: string) => request<JobDetail>(`/api/jobs/${id}`),
  submitDecision: (jobId: string, checkpointId: string, decision: DecisionPayload) =>
    request<JobDetail>(`/api/jobs/${jobId}/checkpoints/${checkpointId}/decision`, {
      method: 'POST',
      body: JSON.stringify(decision),
    }),
  triggerFollowUp: (
    jobId: string,
    payload: { action_id?: string; label?: string; webhook_url?: string; inputs?: Record<string, unknown> }
  ) =>
    request<Job>(`/api/jobs/${jobId}/follow-up`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  syncJobStatus: (jobId: string) =>
    request<JobDetail>(`/api/jobs/${jobId}/sync-status`, { method: 'POST' }),

  // Settings & n8n
  getSettings: () => request<RuntimeSettings>('/api/settings'),
  updateSettings: (data: Partial<RuntimeSettings>) =>
    request<RuntimeSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(data) }),
  testN8n: () => request<N8nTestResult>('/api/settings/test-n8n', { method: 'POST' }),
  listN8nWorkflows: () => request<N8nWorkflowSummary[]>('/api/settings/n8n/workflows'),
  importStarterTemplates: () =>
    request<ImportTemplatesResult>('/api/settings/n8n/import-templates', { method: 'POST' }),
  seedStarterBlueprint: () =>
    request<{ seeded_blueprints: number }>('/api/settings/seed-starter-blueprint', {
      method: 'POST',
    }),
};
