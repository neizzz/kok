import {
  resolveExternalBrowserUrl,
  type N8nTestResult,
  type RuntimeSettings,
} from '../../domain/entities/settings.ts';
import type { SettingsGateway } from '../ports/gateways.ts';
import type { NotifierPort } from '../ports/notifier.ts';
import type { HostEnvironment } from '../ports/system.ts';

export class SettingsUseCases {
  private readonly settingsGateway: SettingsGateway;
  private readonly notifier: NotifierPort;
  private readonly hostEnv: HostEnvironment;

  constructor(
    settingsGateway: SettingsGateway,
    notifier: NotifierPort,
    hostEnv: HostEnvironment,
  ) {
    this.settingsGateway = settingsGateway;
    this.notifier = notifier;
    this.hostEnv = hostEnv;
  }

  get(): Promise<RuntimeSettings> {
    return this.settingsGateway.getSettings();
  }

  async save(input: { n8nApiKey: string; n8nPublicUrl: string }): Promise<RuntimeSettings> {
    const updated = await this.settingsGateway.updateSettings({
      n8n_api_key: input.n8nApiKey.trim(),
      n8n_public_url: input.n8nPublicUrl.trim(),
    });
    this.notifier.success('n8n 연동 설정이 저장되었습니다.');
    return updated;
  }

  async testConnection(): Promise<N8nTestResult> {
    const res = await this.settingsGateway.testN8n();
    if (res.ok) {
      this.notifier.success(res.message);
    } else {
      this.notifier.error(res.message, { title: 'n8n 연결 실패' });
    }
    return res;
  }

  resolveExternalUrl(rawUrl: string): string {
    return resolveExternalBrowserUrl(rawUrl, this.hostEnv.getCurrentHostname());
  }
}
