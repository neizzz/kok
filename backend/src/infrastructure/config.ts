import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import type { RuntimeSettingsDefaults } from '../domain/entities/settings.js';

export interface AppConfig {
  host: string;
  port: number;
  mongodbUri: string;
  mongodbDb: string;
  corsOrigins: string[];
  n8nTemplatesDir: string;
  schedulerEnabled: boolean;
  schedulerPollIntervalMs: number;
  settingsDefaults: RuntimeSettingsDefaults;
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const defaultTemplatesDir = path.resolve(currentDir, '../../../n8n/templates');

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  dotenv.config();

  const corsRaw = env.CORS_ORIGINS || 'http://localhost:24100,http://127.0.0.1:24100';
  const corsOrigins = corsRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    host: env.HOST || '0.0.0.0',
    port: Number(env.PORT || 8000),
    mongodbUri: env.MONGODB_URI || 'mongodb://localhost:24400',
    mongodbDb: env.MONGODB_DB || 'kok_content',
    corsOrigins,
    n8nTemplatesDir: env.N8N_TEMPLATES_DIR || defaultTemplatesDir,
    schedulerEnabled: env.SCHEDULER_ENABLED !== 'false',
    schedulerPollIntervalMs: Math.max(1000, Number(env.SCHEDULER_POLL_INTERVAL_MS || 15_000)),
    settingsDefaults: {
      n8nBaseUrl: env.N8N_BASE_URL || 'http://localhost:24300',
      n8nPublicUrl: env.N8N_PUBLIC_URL || 'http://localhost:24300',
      n8nApiKey: env.N8N_API_KEY || '',
      webhookSecret: env.WEBHOOK_SECRET || 'kok-dev-secret-change-me',
      callbackBaseUrl: env.CALLBACK_BASE_URL || 'http://localhost:24200',
    },
  };
}
