export interface RuntimeSettings {
  n8n_base_url: string;
  n8n_public_url: string;
  n8n_api_key: string;
  webhook_secret: string;
  callback_base_url: string;
  updated_at?: string | null;
}

export interface N8nTestResult {
  ok: boolean;
  message: string;
  workflow_count?: number | null;
}

export function resolveExternalBrowserUrl(rawUrl: string, currentHost: string): string {
  try {
    const parsed = new URL(rawUrl);
    const isLocalTarget =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const isRemoteViewer =
      Boolean(currentHost) && currentHost !== 'localhost' && currentHost !== '127.0.0.1';

    if (isLocalTarget && isRemoteViewer) {
      parsed.hostname = currentHost;
      return parsed.toString();
    }
  } catch {
    // Keep original string if not a valid absolute URL
  }
  return rawUrl;
}
