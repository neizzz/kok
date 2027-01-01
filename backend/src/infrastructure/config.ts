import dotenv from 'dotenv';
import type { ZeroTrustConfig } from '../application/useCases/auth.js';
import type { RuntimeSettingsDefaults } from '../domain/entities/settings.js';

export interface AppConfig {
  host: string;
  port: number;
  mongodbUri: string;
  mongodbDb: string;
  corsOrigins: string[];
  assetStorageDir: string;
  assetSourceBaseUrls: string[];
  holoboxApiBaseUrl: string;
  holoboxApiToken: string;
  settingsDefaults: RuntimeSettingsDefaults;
  zeroTrust: ZeroTrustConfig;
}

function parseBoolEnv(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value.trim() === '') return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === 'off') {
    return false;
  }
  return true;
}

function parsePositiveNumber(value: string | undefined, defaultValue: number): number {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : defaultValue;
}

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  dotenv.config();

  const corsRaw = env.CORS_ORIGINS || 'http://localhost:24100,http://127.0.0.1:24100';
  const corsOrigins = corsRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const sessionTtlHours = parsePositiveNumber(env.ZERO_TRUST_SESSION_TTL_HOURS, 168);
  const pairingTtlMinutes = parsePositiveNumber(env.ZERO_TRUST_PAIRING_TTL_MINUTES, 10);

  const assetSourceRaw =
    env.ASSET_SOURCE_BASE_URLS ||
    env.ASSET_SOURCE_BASE_URL ||
    'http://host.docker.internal:8190/files,http://127.0.0.1:8190/files';
  const assetSourceBaseUrls = assetSourceRaw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  return {
    host: env.HOST || '0.0.0.0',
    port: Number(env.PORT || 8000),
    mongodbUri: env.MONGODB_URI || 'mongodb://localhost:24400',
    mongodbDb: env.MONGODB_DB || 'kok_content',
    corsOrigins,
    assetStorageDir: env.ASSET_STORAGE_DIR || './data/assets',
    assetSourceBaseUrls,
    holoboxApiBaseUrl: (env.HOLOBOX_API_BASE_URL || 'http://host.docker.internal:4100').trim(),
    holoboxApiToken: (env.HOLOBOX_API_TOKEN || '').trim(),
    settingsDefaults: {
      n8nBaseUrl: env.N8N_BASE_URL || 'http://localhost:5678',
      n8nPublicUrl: env.N8N_PUBLIC_URL || 'http://localhost:5678',
      n8nApiKey: env.N8N_API_KEY || '',
      webhookSecret: env.WEBHOOK_SECRET || 'kok-dev-secret-change-me',
      callbackBaseUrl: env.CALLBACK_BASE_URL || 'http://localhost:24200',
    },
    zeroTrust: {
      enabled: parseBoolEnv(env.ZERO_TRUST_ENABLED, true),
      allowLocalBypass: parseBoolEnv(env.ZERO_TRUST_ALLOW_LOCALHOST, true),
      bootstrapCode: (env.ZERO_TRUST_BOOTSTRAP_CODE ?? '').trim(),
      sessionTtlMs: sessionTtlHours * 60 * 60 * 1000,
      pairingCodeTtlMs: pairingTtlMinutes * 60 * 1000,
      challengeTtlMs: 2 * 60 * 1000,
    },
  };
}
