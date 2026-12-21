import type { SettingsGateway } from '../../application/ports/gateways.ts';
import type { N8nTestResult, RuntimeSettings } from '../../domain/entities/settings.ts';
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
}
