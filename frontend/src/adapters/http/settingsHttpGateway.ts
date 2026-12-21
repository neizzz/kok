import type { SettingsGateway } from '../../application/ports/gateways.ts';
import type {
  ImportTemplatesResult,
  N8nTestResult,
  N8nWorkflowSummary,
  RuntimeSettings,
} from '../../domain/entities/settings.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpSettingsGateway implements SettingsGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  getSettings(): Promise<RuntimeSettings> {
    return this.http.request<RuntimeSettings>('/api/settings');
  }

  updateSettings(data: Partial<RuntimeSettings>): Promise<RuntimeSettings> {
    return this.http.request<RuntimeSettings>('/api/settings', {
      method: 'PUT',
      body: data,
    });
  }

  testN8n(): Promise<N8nTestResult> {
    return this.http.request<N8nTestResult>('/api/settings/test-n8n', {
      method: 'POST',
    });
  }

  listN8nWorkflows(): Promise<N8nWorkflowSummary[]> {
    return this.http.request<N8nWorkflowSummary[]>('/api/settings/n8n/workflows');
  }

  activateN8nWorkflow(workflowId: string): Promise<N8nWorkflowSummary> {
    return this.http.request<N8nWorkflowSummary>(
      `/api/settings/n8n/workflows/${workflowId}/activate`,
      { method: 'POST' },
    );
  }

  deactivateN8nWorkflow(workflowId: string): Promise<N8nWorkflowSummary> {
    return this.http.request<N8nWorkflowSummary>(
      `/api/settings/n8n/workflows/${workflowId}/deactivate`,
      { method: 'POST' },
    );
  }

  importStarterTemplates(): Promise<ImportTemplatesResult> {
    return this.http.request<ImportTemplatesResult>('/api/settings/n8n/import-templates', {
      method: 'POST',
    });
  }
}
