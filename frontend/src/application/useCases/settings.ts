import {
  resolveExternalBrowserUrl,
  type ImportTemplatesResult,
  type N8nTestResult,
  type N8nWorkflowSummary,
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
    this.notifier.success('설정이 저장되었습니다.');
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

  listWorkflows(): Promise<N8nWorkflowSummary[]> {
    return this.settingsGateway.listN8nWorkflows();
  }

  async toggleWorkflowActive(workflowId: string, active: boolean): Promise<N8nWorkflowSummary> {
    const updated = active
      ? await this.settingsGateway.activateN8nWorkflow(workflowId)
      : await this.settingsGateway.deactivateN8nWorkflow(workflowId);
    this.notifier.success(
      `'${updated.name}' 워크플로가 ${updated.active ? '활성화' : '비활성화'}되었습니다.`,
    );
    return updated;
  }

  async importStarterTemplates(): Promise<ImportTemplatesResult> {
    const res = await this.settingsGateway.importStarterTemplates();
    this.notifier.success(`스타터 워크플로 ${res.imported.length}건을 임포트했습니다.`);
    return res;
  }

  resolveExternalUrl(rawUrl: string): string {
    return resolveExternalBrowserUrl(rawUrl, this.hostEnv.getCurrentHostname());
  }
}
