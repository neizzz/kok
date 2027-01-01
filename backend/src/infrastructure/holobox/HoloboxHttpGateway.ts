import type {
  HoloboxRemotePersonaRequest,
  HoloboxRemoteReactionRequest,
  HoloboxStudioGateway,
} from '../../application/ports/holobox.js';
import type { HoloboxBaseTheme } from '../../domain/entities/asset.js';
import {
  HOLOBOX_REACTION_TRIGGER_TYPES,
  type HoloboxPersonaApplyResult,
  type HoloboxPersonaSummary,
  type HoloboxReactionApplyResult,
  type HoloboxReactionSummary,
  type HoloboxReactionTriggerType,
  type HoloboxStudioStatus,
} from '../../domain/entities/holobox.js';
import { ExternalEngineError } from '../../domain/errors.js';

export interface HoloboxHttpGatewayOptions {
  baseUrl: string;
  apiToken?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function toBaseTheme(val: unknown): HoloboxBaseTheme {
  if (val === 'ttori' || val === 'bongpro' || val === 'vivi') return val;
  return 'vivi';
}

function toTriggerType(val: unknown): HoloboxReactionTriggerType {
  if (
    typeof val === 'string' &&
    (HOLOBOX_REACTION_TRIGGER_TYPES as readonly string[]).includes(val)
  ) {
    return val as HoloboxReactionTriggerType;
  }
  return 'manual';
}

function extractErrorMessage(bodyText: string, status: number): string {
  try {
    const parsed = JSON.parse(bodyText) as Record<string, unknown>;
    const detail = parsed.detail ?? parsed.message ?? parsed.error;
    if (typeof detail === 'string' && detail.trim()) {
      return detail.trim();
    }
  } catch {
    // Plain text fallback
  }
  const snippet = bodyText.trim().slice(0, 240);
  return snippet || `HTTP ${status}`;
}

export class HoloboxHttpGateway implements HoloboxStudioGateway {
  private readonly baseUrl: string;
  private readonly apiToken: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: HoloboxHttpGatewayOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.apiToken = (options.apiToken ?? '').trim();
    this.timeoutMs = options.timeoutMs ?? 60_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...(extra ?? {}) };
    if (this.apiToken) {
      headers.Authorization = `Bearer ${this.apiToken}`;
    }
    return headers;
  }

  private async requestWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs = this.timeoutMs,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await this.fetchImpl(url, { ...init, signal: controller.signal });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ExternalEngineError(
        `Holobox Studio API(${this.baseUrl})에 연결하지 못했습니다: ${msg}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async checkHealth(): Promise<HoloboxStudioStatus> {
    const url = `${this.baseUrl}/api/studio/health`;
    try {
      const resp = await this.requestWithTimeout(
        url,
        { method: 'GET', headers: this.buildHeaders() },
        5_000,
      );
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        return {
          ok: false,
          baseUrl: this.baseUrl,
          version: null,
          message: `Holobox Studio API 응답 오류 (${extractErrorMessage(text, resp.status)})`,
        };
      }
      const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      return {
        ok: true,
        baseUrl: this.baseUrl,
        version: typeof data.version === 'string' ? data.version : null,
        message:
          typeof data.message === 'string' && data.message.trim()
            ? data.message.trim()
            : 'Holobox Studio API 연결됨',
      };
    } catch (err) {
      return {
        ok: false,
        baseUrl: this.baseUrl,
        version: null,
        message:
          err instanceof Error
            ? err.message
            : `Holobox Studio API(${this.baseUrl}) 연결 실패`,
      };
    }
  }

  async listPersonas(): Promise<HoloboxPersonaSummary[]> {
    const url = `${this.baseUrl}/api/studio/personas`;
    const resp = await this.requestWithTimeout(
      url,
      { method: 'GET', headers: this.buildHeaders() },
      10_000,
    );
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new ExternalEngineError(
        `Holobox 페르소나 목록 조회 실패: ${extractErrorMessage(text, resp.status)}`,
        resp.status,
      );
    }

    const raw = (await resp.json().catch(() => [])) as unknown;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as Record<string, unknown>)?.personas)
        ? ((raw as Record<string, unknown>).personas as unknown[])
        : [];

    const out: HoloboxPersonaSummary[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim().toLowerCase() : '';
      if (!id) continue;
      out.push({
        id,
        name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : id,
        baseTheme: toBaseTheme(obj.base_theme ?? obj.baseTheme),
        source: 'holobox',
        hasVrm: Boolean(obj.has_vrm ?? obj.hasVrm ?? true),
        hasVoice: Boolean(obj.has_voice ?? obj.hasVoice ?? true),
        hasPrompt: Boolean(obj.has_prompt ?? obj.hasPrompt ?? true),
        reactionsCount:
          typeof obj.reactions_count === 'number'
            ? obj.reactions_count
            : typeof obj.reactionsCount === 'number'
              ? obj.reactionsCount
              : 0,
        updatedAt:
          typeof obj.updated_at === 'string'
            ? obj.updated_at
            : typeof obj.updatedAt === 'string'
              ? obj.updatedAt
              : null,
      });
    }
    return out;
  }

  async listPersonaReactions(personaId: string): Promise<HoloboxReactionSummary[]> {
    const url = `${this.baseUrl}/api/studio/personas/${encodeURIComponent(personaId)}/reactions`;
    const resp = await this.requestWithTimeout(
      url,
      { method: 'GET', headers: this.buildHeaders() },
      10_000,
    );
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new ExternalEngineError(
        `Holobox 리액션 목록 조회 실패: ${extractErrorMessage(text, resp.status)}`,
        resp.status,
      );
    }

    const raw = (await resp.json().catch(() => [])) as unknown;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as Record<string, unknown>)?.reactions)
        ? ((raw as Record<string, unknown>).reactions as unknown[])
        : [];

    const out: HoloboxReactionSummary[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      if (!id) continue;
      out.push({
        id,
        personaId,
        name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : id,
        triggerType: toTriggerType(obj.trigger_type ?? obj.triggerType),
        triggerKeywords: Array.isArray(obj.trigger_keywords)
          ? obj.trigger_keywords.filter((k): k is string => typeof k === 'string')
          : Array.isArray(obj.triggerKeywords)
            ? obj.triggerKeywords.filter((k): k is string => typeof k === 'string')
            : [],
        minSuperchatKrw:
          typeof obj.min_superchat_krw === 'number'
            ? obj.min_superchat_krw
            : typeof obj.minSuperchatKrw === 'number'
              ? obj.minSuperchatKrw
              : null,
        hasVrma: Boolean(obj.has_vrma ?? obj.hasVrma),
        hasAudio: Boolean(obj.has_audio ?? obj.hasAudio),
        hasBackdrop: Boolean(obj.has_backdrop ?? obj.hasBackdrop),
        hasCameraTimeline: Boolean(obj.has_camera_timeline ?? obj.hasCameraTimeline),
        hasStageSpec: Boolean(obj.has_stage_spec ?? obj.hasStageSpec),
        updatedAt:
          typeof obj.updated_at === 'string'
            ? obj.updated_at
            : typeof obj.updatedAt === 'string'
              ? obj.updatedAt
              : null,
      });
    }
    return out;
  }

  async applyPersonaProfile(
    request: HoloboxRemotePersonaRequest,
  ): Promise<HoloboxPersonaApplyResult> {
    const url = `${this.baseUrl}/api/studio/personas/${encodeURIComponent(request.personaId)}`;
    const form = new FormData();

    const manifest = {
      id: request.personaId,
      name: request.personaName,
      base_theme: request.baseTheme,
      prompt: request.prompt,
      traits: request.traits ?? null,
      voice_meta: request.voiceMeta
        ? {
            voice: request.voiceMeta.voice ?? null,
            style_blend: request.voiceMeta.styleBlend ?? null,
            processing: request.voiceMeta.processing ?? null,
            instruct: request.voiceMeta.instruct ?? null,
            recipe_url: request.voiceMeta.recipeUrl ?? null,
            tts_engine: request.voiceMeta.ttsEngine ?? null,
            speed: request.voiceMeta.speed ?? null,
          }
        : null,
      vrm_url: request.vrmUrlFallback ?? null,
      voice_url: request.voiceUrlFallback ?? null,
      source_asset_ids: {
        vrm_asset_id: request.sourceAssetIds.vrmAssetId ?? null,
        voice_asset_id: request.sourceAssetIds.voiceAssetId ?? null,
        prompt_asset_id: request.sourceAssetIds.promptAssetId ?? null,
      },
    };
    form.append('manifest', JSON.stringify(manifest));

    const uploadedFiles: string[] = [];
    if (request.vrm) {
      form.append(
        'vrm',
        new Blob([request.vrm.bytes], { type: request.vrm.contentType }),
        request.vrm.fileName,
      );
      uploadedFiles.push(request.vrm.fileName);
    }
    if (request.voice) {
      form.append(
        'voice',
        new Blob([request.voice.bytes], { type: request.voice.contentType }),
        request.voice.fileName,
      );
      uploadedFiles.push(request.voice.fileName);
    }

    const resp = await this.requestWithTimeout(url, {
      method: 'PUT',
      headers: this.buildHeaders(),
      body: form,
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new ExternalEngineError(
        `Holobox 프로필 적용 실패 (${resp.status}): ${extractErrorMessage(text, resp.status)}`,
        resp.status,
      );
    }

    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      applied: true,
      personaId: request.personaId,
      personaName: request.personaName,
      baseTheme: request.baseTheme,
      profilePath:
        typeof data.profile_path === 'string'
          ? data.profile_path
          : typeof data.profilePath === 'string'
            ? data.profilePath
            : null,
      uploadedFiles: Array.isArray(data.uploaded_files)
        ? data.uploaded_files.filter((x): x is string => typeof x === 'string')
        : uploadedFiles,
      savedProfileAssetId: null,
      message:
        typeof data.message === 'string' && data.message.trim()
          ? data.message.trim()
          : `Holobox 프로필 '${request.personaName}'(${request.personaId})에 적용되었습니다.`,
      holoboxResponse: data,
    };
  }

  async applyPersonaReaction(
    request: HoloboxRemoteReactionRequest,
  ): Promise<HoloboxReactionApplyResult> {
    const url = `${this.baseUrl}/api/studio/personas/${encodeURIComponent(request.personaId)}/reactions/${encodeURIComponent(request.reactionId)}`;
    const form = new FormData();

    const manifest = {
      id: request.reactionId,
      persona_id: request.personaId,
      name: request.reactionName,
      trigger_type: request.triggerType,
      trigger_keywords: request.triggerKeywords,
      min_superchat_krw: request.minSuperchatKrw,
      base_theme: request.baseTheme,
      camera_timeline: request.cameraTimeline,
      stage_spec: request.stageSpec,
      vrma_url: request.vrmaUrlFallback ?? null,
      audio_url: request.audioUrlFallback ?? null,
      backdrop_url: request.backdropUrlFallback ?? null,
      activate_now: request.activateNow,
      source_asset_ids: {
        vrma_asset_id: request.sourceAssetIds.vrmaAssetId ?? null,
        backdrop_asset_id: request.sourceAssetIds.backdropAssetId ?? null,
        camera_asset_id: request.sourceAssetIds.cameraAssetId ?? null,
      },
    };
    form.append('manifest', JSON.stringify(manifest));

    const uploadedFiles: string[] = [];
    if (request.vrma) {
      form.append(
        'vrma',
        new Blob([request.vrma.bytes], { type: request.vrma.contentType }),
        request.vrma.fileName,
      );
      uploadedFiles.push(request.vrma.fileName);
    }
    if (request.audio) {
      form.append(
        'audio',
        new Blob([request.audio.bytes], { type: request.audio.contentType }),
        request.audio.fileName,
      );
      uploadedFiles.push(request.audio.fileName);
    }
    if (request.backdrop) {
      form.append(
        'backdrop',
        new Blob([request.backdrop.bytes], { type: request.backdrop.contentType }),
        request.backdrop.fileName,
      );
      uploadedFiles.push(request.backdrop.fileName);
    }

    const resp = await this.requestWithTimeout(url, {
      method: 'PUT',
      headers: this.buildHeaders(),
      body: form,
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new ExternalEngineError(
        `Holobox 리액션 반영 실패 (${resp.status}): ${extractErrorMessage(text, resp.status)}`,
        resp.status,
      );
    }

    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      applied: true,
      personaId: request.personaId,
      reactionId: request.reactionId,
      reactionName: request.reactionName,
      uploadedFiles: Array.isArray(data.uploaded_files)
        ? data.uploaded_files.filter((x): x is string => typeof x === 'string')
        : uploadedFiles,
      activated: Boolean(data.activated ?? request.activateNow),
      message:
        typeof data.message === 'string' && data.message.trim()
          ? data.message.trim()
          : `'${request.personaId}' 페르소나에 리액션 '${request.reactionName}'이(가) 반영되었습니다.`,
      holoboxResponse: data,
    };
  }
}
