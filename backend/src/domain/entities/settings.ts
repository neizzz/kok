export interface RuntimeSettings {
  n8nBaseUrl: string;
  n8nPublicUrl: string;
  n8nApiKey: string;
  webhookSecret: string;
  callbackBaseUrl: string;
  updatedAt: Date | null;
}

export interface RuntimeSettingsDefaults {
  n8nBaseUrl: string;
  n8nPublicUrl: string;
  n8nApiKey: string;
  webhookSecret: string;
  callbackBaseUrl: string;
}

export interface RuntimeSettingsPatch {
  n8nBaseUrl?: string | null;
  n8nPublicUrl?: string | null;
  n8nApiKey?: string | null;
  webhookSecret?: string | null;
  callbackBaseUrl?: string | null;
}

export function trimTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, '');
}

export function resolveRuntimeSettings(
  stored: Partial<RuntimeSettings> | null,
  defaults: RuntimeSettingsDefaults,
): RuntimeSettings {
  return {
    n8nBaseUrl: trimTrailingSlashes(stored?.n8nBaseUrl || defaults.n8nBaseUrl),
    n8nPublicUrl: trimTrailingSlashes(stored?.n8nPublicUrl || defaults.n8nPublicUrl),
    n8nApiKey:
      stored?.n8nApiKey !== undefined && stored.n8nApiKey !== null
        ? stored.n8nApiKey
        : defaults.n8nApiKey,
    webhookSecret: stored?.webhookSecret || defaults.webhookSecret,
    callbackBaseUrl: trimTrailingSlashes(stored?.callbackBaseUrl || defaults.callbackBaseUrl),
    updatedAt: stored?.updatedAt ?? null,
  };
}

export function mergeRuntimeSettings(
  current: RuntimeSettings,
  patch: RuntimeSettingsPatch,
  now: Date,
): RuntimeSettings {
  return {
    n8nBaseUrl: trimTrailingSlashes(patch.n8nBaseUrl || current.n8nBaseUrl),
    n8nPublicUrl: trimTrailingSlashes(patch.n8nPublicUrl || current.n8nPublicUrl),
    n8nApiKey:
      patch.n8nApiKey !== undefined && patch.n8nApiKey !== null
        ? patch.n8nApiKey
        : current.n8nApiKey,
    webhookSecret: patch.webhookSecret || current.webhookSecret,
    callbackBaseUrl: trimTrailingSlashes(patch.callbackBaseUrl || current.callbackBaseUrl),
    updatedAt: now,
  };
}
