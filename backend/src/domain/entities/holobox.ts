import { ValidationError } from '../errors.js';
import type { HoloboxBaseTheme } from './asset.js';

export const HOLOBOX_REACTION_TRIGGER_TYPES = [
  'manual',
  'superchat',
  'keyword',
  'dance',
  'idle',
] as const;

export type HoloboxReactionTriggerType = (typeof HOLOBOX_REACTION_TRIGGER_TYPES)[number];

export interface HoloboxStudioStatus {
  ok: boolean;
  baseUrl: string;
  version: string | null;
  message: string;
}

export interface HoloboxPersonaSummary {
  id: string;
  name: string;
  baseTheme: HoloboxBaseTheme;
  source: 'holobox' | 'builtin' | 'kok_local';
  hasVrm: boolean;
  hasVoice: boolean;
  hasPrompt: boolean;
  reactionsCount: number;
  updatedAt: string | null;
}

export interface HoloboxReactionSummary {
  id: string;
  personaId: string;
  name: string;
  triggerType: HoloboxReactionTriggerType;
  triggerKeywords: string[];
  minSuperchatKrw: number | null;
  hasVrma: boolean;
  hasAudio: boolean;
  hasBackdrop: boolean;
  hasCameraTimeline: boolean;
  hasStageSpec: boolean;
  updatedAt: string | null;
}

export interface HoloboxPersonaApplyResult {
  applied: boolean;
  personaId: string;
  personaName: string;
  baseTheme: HoloboxBaseTheme;
  profilePath: string | null;
  uploadedFiles: string[];
  savedProfileAssetId: string | null;
  message: string;
  holoboxResponse?: Record<string, unknown> | null;
}

export interface HoloboxReactionApplyResult {
  applied: boolean;
  personaId: string;
  reactionId: string;
  reactionName: string;
  uploadedFiles: string[];
  activated: boolean;
  message: string;
  holoboxResponse?: Record<string, unknown> | null;
}

export const HOLOBOX_BUILTIN_PERSONAS: ReadonlyArray<{
  id: HoloboxBaseTheme;
  name: string;
}> = [
  { id: 'vivi', name: '비비' },
  { id: 'ttori', name: '또리' },
  { id: 'bongpro', name: '봉프로' },
];

export function normalizeHoloboxId(raw: string, fieldLabel: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) {
    throw new ValidationError(`${fieldLabel}는 영문 소문자·숫자·하이픈으로 입력하세요.`);
  }
  if (cleaned.length > 64) {
    throw new ValidationError(`${fieldLabel}는 64자 이하로 입력하세요.`);
  }
  return cleaned;
}

export function deriveHoloboxSlug(rawName: string, fallbackPrefix: string): string {
  const ascii = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (ascii) return ascii;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function validateHoloboxDisplayName(raw: string, fieldLabel: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError(`${fieldLabel}은(는) 비어 있을 수 없습니다.`);
  }
  if (trimmed.length > 120) {
    throw new ValidationError(`${fieldLabel}은(는) 120자 이하로 입력하세요.`);
  }
  return trimmed;
}

export function normalizeKeywords(raw?: string[] | null): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().slice(0, 40);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= 20) break;
  }
  return out;
}
