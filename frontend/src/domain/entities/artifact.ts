import { detectPlatforms, type PlatformId } from './platform.ts';

export interface MediaItem {
  type: 'image' | 'video' | 'audio' | 'embed' | 'file';
  url: string;
  caption: string;
}

export interface SourceLinkItem {
  id?: string;
  type: string;
  category?: string;
  title: string;
  source?: string;
  stats?: string;
  contentSource?: string;
  url: string;
}

export interface RigExpressionStat {
  key: string;
  label: string;
  peak: number;
  avg: number;
}

export interface RigViewerConfig {
  videoUrl: string;
  audioUrl?: string;
  thumbnailUrl?: string;
  rigDataUrl: string;
  vrmaUrl?: string;
  bvhUrl?: string;
  sourceUrl?: string;
  title: string;
  channel?: string;
  durationSec: number;
  fps: number;
  frameCount: number;
  width: number;
  height: number;
  hasBody: boolean;
  hasFace: boolean;
  bodyDetectionRate: number;
  faceDetectionRate: number;
  estimatedBpm?: number;
  defaultRigMode: 'both' | 'body' | 'face';
  topExpressions: RigExpressionStat[];
}

export interface ArtifactPayload {
  content_type: 'markdown' | 'text' | 'html' | 'json' | 'media';
  title: string;
  body: string;
  media: MediaItem[];
  metadata: Record<string, unknown>;
}

export interface CardPreviewData {
  category: string;
  title: string;
  thumbnailUrl: string | null;
  mediaImages: { url: string; caption: string }[];
  bullets: string[];
  tags: string[];
  /** 텍스트 태그 대신 카드에 보여주는 플랫폼 아이콘 목록 */
  platforms: PlatformId[];
  holoboxEmbed: HoloboxEmbedConfig | null;
  rigViewer: RigViewerConfig | null;
}

export type HoloboxPersonaId = 'vivi' | 'ttori' | 'bongpro';

export type HoloboxCameraPresetId =
  | 'front-close'
  | 'front-medium'
  | 'front-full'
  | 'low-angle'
  | 'high-angle'
  | 'side-left'
  | 'side-right'
  | 'orbit-left'
  | 'orbit-right'
  | 'dolly-in'
  | 'dolly-out'
  | 'dutch-tilt'
  | 'auto-showcase';

export interface HoloboxCameraCue {
  at: number;
  duration: number;
  preset: HoloboxCameraPresetId;
  transition?: 'cut' | 'smooth';
  fov?: number;
  shake?: number;
  heightOffset?: number;
  distanceScale?: number;
}

export interface HoloboxCameraTimeline {
  loop?: boolean;
  totalDuration?: number;
  cues: HoloboxCameraCue[];
}

export type HoloboxCameraOptionMode = 'fixed' | 'smooth' | 'cut' | 'hybrid';
export type HoloboxBodyFraming = 'full_body' | 'knees_up' | 'waist_up' | 'bust_up';

export interface HoloboxCameraOption {
  id: string;
  label: string;
  description?: string;
  mode: HoloboxCameraOptionMode;
  isDefault: boolean;
  timeline: HoloboxCameraTimeline;
}

export interface HoloboxStageProductionSpec {
  baseTheme?: HoloboxPersonaId;
  skyHorizon?: string;
  skyZenith?: string;
  skyGlow?: string;
  fogColor?: string;
  darkness?: number;
  keyLightColor?: string;
  keyLightIntensity?: number;
  fillLightColor?: string;
  fillLightIntensity?: number;
  spotLeftColor?: string;
  spotRightColor?: string;
  spotIntensity?: number;
  strobeBpm?: number;
  mirrorBall?: boolean;
  stageRing?: boolean;
  floorGlowColor?: string;
  particles?: 'none' | 'sparkles' | 'confetti' | 'neon-rain' | 'petals' | 'embers';
  particleColor?: string;
  particleDensity?: number;
  backdropOpacity?: number;
  cues?: Array<{
    at: number;
    darkness?: number;
    spotLeftColor?: string;
    spotRightColor?: string;
    spotIntensity?: number;
    floorGlowColor?: string;
    particleColor?: string;
  }>;
}

export interface HoloboxOverlayChatMessage {
  displayName: string;
  text: string;
  amountKrw?: number;
}

export interface HoloboxEmbedConfig {
  embedUrl?: string;
  vrmUrl?: string;
  customAvatarName?: string;
  vrmaUrl?: string;
  audioUrl?: string;
  backdropUrl?: string;
  cameraTimeline?: HoloboxCameraTimeline;
  cameraOptions?: HoloboxCameraOption[];
  defaultCameraId?: string;
  bodyFraming?: HoloboxBodyFraming;
  stageProduction?: HoloboxStageProductionSpec;
  productionId?: string;
  persona: HoloboxPersonaId;
  theme: HoloboxPersonaId;
  personas: HoloboxPersonaId[];
  overlay: boolean;
  fit: 'fill' | 'contain';
  align: 'auto' | 'center' | 'broadcast';
  initialAction?: 'dance' | 'dance-loop' | 'speech' | null;
  previewNote?: string;
  sampleChat: HoloboxOverlayChatMessage[];
}

export const HOLOBOX_PERSONA_LABELS: Record<HoloboxPersonaId, string> = {
  vivi: '비비',
  ttori: '또리',
  bongpro: '봉프로',
};

const VALID_HOLOBOX_PERSONAS = new Set<HoloboxPersonaId>(['vivi', 'ttori', 'bongpro']);

const MV_PRESET_TO_PERSONA: Record<string, HoloboxPersonaId> = {
  'retro-mv': 'vivi',
  'recess-notebook': 'ttori',
  'coin-chart': 'bongpro',
};

const DEFAULT_SAMPLE_CHAT: Record<HoloboxPersonaId, HoloboxOverlayChatMessage[]> = {
  vivi: [
    { displayName: '퇴근길청취자', text: '오늘도 차분한 목소리 들으니까 마음이 편해져요' },
    { displayName: '별빛라떼', text: '비비님 사연 공감돼요! 춤도 한 번 보여주세요!', amountKrw: 10000 },
  ],
  ttori: [
    { displayName: '문방구단골', text: '또리야 오늘 급식 뭐 나왔어?ㅋㅋ' },
    { displayName: '딱지왕', text: '또리 챌린지 춤 보여줘!', amountKrw: 5000 },
  ],
  bongpro: [
    { displayName: '존버직장인', text: '형 오늘 내 계좌도 파란불이야 ㅋㅋ' },
    { displayName: '거래량폭발', text: '상한가 기원 춤 한 번 가자!', amountKrw: 10000 },
  ],
};

function toValidPersona(value: unknown): HoloboxPersonaId | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase() as HoloboxPersonaId;
  return VALID_HOLOBOX_PERSONAS.has(normalized) ? normalized : null;
}

function personaFromPreset(preset: unknown): HoloboxPersonaId | null {
  if (typeof preset !== 'string') return null;
  return MV_PRESET_TO_PERSONA[preset.trim().toLowerCase()] ?? null;
}

function parseSampleChat(raw: unknown): HoloboxOverlayChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const items: HoloboxOverlayChatMessage[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const displayName = typeof obj.displayName === 'string' ? obj.displayName.trim() : '';
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    if (!displayName || !text) continue;
    const amountKrw =
      typeof obj.amountKrw === 'number' && Number.isFinite(obj.amountKrw) && obj.amountKrw > 0
        ? obj.amountKrw
        : undefined;
    items.push(amountKrw ? { displayName, text, amountKrw } : { displayName, text });
  }
  return items;
}

function extractUrlByExt(
  artifact: ArtifactPayload | null | undefined,
  candidates: unknown[],
  extPattern: RegExp,
  mediaType?: MediaItem['type'],
): string | undefined {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  if (Array.isArray(artifact?.media)) {
    const matched = artifact.media.find((m) => {
      if (typeof m.url !== 'string' || !m.url.trim()) return false;
      if (mediaType && m.type !== mediaType) return false;
      return extPattern.test(m.url.trim());
    });
    if (matched?.url?.trim()) {
      return matched.url.trim();
    }
  }
  return undefined;
}

function extractVrmUrl(
  artifact: ArtifactPayload | null | undefined,
  explicit: Record<string, unknown> | null,
): string | undefined {
  return extractUrlByExt(artifact, [explicit?.vrm_url, artifact?.metadata?.vrm_url], /\.vrm(?:$|\?)/i);
}

function extractCameraTimeline(
  raw: unknown,
): HoloboxCameraTimeline | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.cues) || obj.cues.length === 0) return undefined;
  return obj as unknown as HoloboxCameraTimeline;
}

const VALID_BODY_FRAMINGS = new Set<HoloboxBodyFraming>([
  'full_body',
  'knees_up',
  'waist_up',
  'bust_up',
]);

function extractBodyFraming(raw: unknown): HoloboxBodyFraming | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase() as HoloboxBodyFraming;
  return VALID_BODY_FRAMINGS.has(normalized) ? normalized : undefined;
}

function extractCameraOptions(raw: unknown): HoloboxCameraOption[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const options: HoloboxCameraOption[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    const timeline = extractCameraTimeline(obj.timeline);
    if (!id || !label || !timeline || seen.has(id)) continue;
    seen.add(id);
    const rawMode = typeof obj.mode === 'string' ? obj.mode.trim().toLowerCase() : '';
    const mode: HoloboxCameraOptionMode =
      rawMode === 'fixed' || rawMode === 'smooth' || rawMode === 'cut' || rawMode === 'hybrid'
        ? rawMode
        : 'smooth';
    const description =
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : undefined;
    options.push({
      id,
      label,
      description,
      mode,
      isDefault: obj.is_default === true || obj.isDefault === true,
      timeline,
    });
  }
  return options.length > 0 ? options : undefined;
}

function extractStageProduction(
  raw: unknown,
): HoloboxStageProductionSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  if (Object.keys(obj).length === 0) return undefined;
  return obj as HoloboxStageProductionSpec;
}

export function extractHoloboxEmbed(
  source: { title?: string; source_name?: string; inputs?: Record<string, unknown> } | undefined,
  artifact: ArtifactPayload | null | undefined,
): HoloboxEmbedConfig | null {
  const meta = artifact?.metadata ?? {};
  const explicit =
    meta.holobox_embed && typeof meta.holobox_embed === 'object' && !Array.isArray(meta.holobox_embed)
      ? (meta.holobox_embed as Record<string, unknown>)
      : null;

  const sourceName = (source?.source_name ?? '').toLowerCase();
  const titleText = `${artifact?.title ?? ''} ${source?.title ?? ''}`.toLowerCase();
  const categoryText = typeof meta.category === 'string' ? meta.category.toLowerCase() : '';
  const tags = Array.isArray(meta.tags)
    ? meta.tags.filter((t): t is string => typeof t === 'string').map((t) => t.toLowerCase())
    : [];

  const vrmUrl = extractVrmUrl(artifact, explicit);
  const vrmaUrl = extractUrlByExt(
    artifact,
    [explicit?.vrma_url, meta.vrma_url],
    /\.vrma(?:$|\?)/i,
  );
  const audioUrl = extractUrlByExt(
    artifact,
    [explicit?.audio_url, meta.audio_url],
    /\.(?:mp3|wav|ogg|m4a)(?:$|\?)/i,
    'audio',
  );
  const backdropUrl =
    (typeof explicit?.backdrop_url === 'string' && explicit.backdrop_url.trim()) ||
    (typeof meta.backdrop_url === 'string' && meta.backdrop_url.trim()) ||
    undefined;
  const cameraOptions =
    extractCameraOptions(explicit?.camera_options) ?? extractCameraOptions(meta.camera_options);
  const bodyFraming =
    extractBodyFraming(explicit?.body_framing) ?? extractBodyFraming(meta.body_framing);
  const explicitDefaultCameraId =
    (typeof explicit?.default_camera_id === 'string' && explicit.default_camera_id.trim()) ||
    (typeof meta.default_camera_id === 'string' && meta.default_camera_id.trim()) ||
    undefined;
  const defaultCameraOption = cameraOptions
    ? (cameraOptions.find((o) => o.id === explicitDefaultCameraId) ??
      cameraOptions.find((o) => o.isDefault) ??
      cameraOptions.find((o) => o.mode === 'fixed') ??
      cameraOptions[0])
    : undefined;
  const defaultCameraId = defaultCameraOption?.id;
  const cameraTimeline =
    extractCameraTimeline(explicit?.camera_timeline) ??
    extractCameraTimeline(meta.camera_timeline) ??
    defaultCameraOption?.timeline;
  const stageProduction =
    extractStageProduction(explicit?.stage_spec) ?? extractStageProduction(meta.stage_spec);
  const productionId =
    (typeof explicit?.production_id === 'string' && explicit.production_id.trim()) ||
    (typeof meta.production_id === 'string' && meta.production_id.trim()) ||
    undefined;

  const hasRichStageAsset = Boolean(
    vrmUrl || vrmaUrl || backdropUrl || cameraTimeline || cameraOptions || stageProduction || productionId,
  );

  const hasGeneratedImage = Array.isArray(artifact?.media)
    ? artifact.media.some((m) => m.type === 'image' && Boolean(m.url))
    : false;
  if (!explicit && !hasRichStageAsset && hasGeneratedImage) {
    return null;
  }

  const isHoloboxRelated =
    Boolean(explicit) ||
    hasRichStageAsset ||
    typeof meta.holobox_embed_url === 'string' ||
    sourceName.includes('holobox') ||
    tags.some((t) => t.includes('holobox')) ||
    titleText.includes('holobox');

  if (!isHoloboxRelated) {
    return null;
  }

  const rawPersonaId = explicit?.persona ?? meta.persona_id;
  const presetFallback = personaFromPreset(meta.music_video_preset);

  const collectedPersonas: HoloboxPersonaId[] = [];
  const pushPersona = (candidate: unknown) => {
    const valid = toValidPersona(candidate);
    if (valid && !collectedPersonas.includes(valid)) {
      collectedPersonas.push(valid);
    }
  };

  if (Array.isArray(explicit?.personas)) {
    for (const p of explicit.personas) pushPersona(p);
  }
  if (Array.isArray(meta.target_personas)) {
    for (const p of meta.target_personas) pushPersona(p);
  }
  pushPersona(rawPersonaId);
  pushPersona(meta.sub_persona_id);

  const persona: HoloboxPersonaId =
    toValidPersona(rawPersonaId) ?? collectedPersonas[0] ?? presetFallback ?? 'vivi';
  if (!collectedPersonas.includes(persona)) {
    collectedPersonas.unshift(persona);
  }

  const theme: HoloboxPersonaId =
    toValidPersona(explicit?.theme) ??
    toValidPersona(stageProduction?.baseTheme) ??
    persona;

  const rawPersonaName =
    (typeof explicit?.avatar_label === 'string' && explicit.avatar_label.trim()) ||
    (typeof meta.persona_name === 'string' && meta.persona_name.trim()) ||
    '';
  const rawPersonaIdStr = typeof rawPersonaId === 'string' ? rawPersonaId.trim() : '';
  const customAvatarName = vrmUrl
    ? rawPersonaName && rawPersonaIdStr && rawPersonaName.toLowerCase() !== rawPersonaIdStr.toLowerCase()
      ? `${rawPersonaName} (${rawPersonaIdStr})`
      : rawPersonaName || rawPersonaIdStr || '생성된 VRM 아바타'
    : undefined;

  let previewNote: string | undefined =
    typeof explicit?.preview_note === 'string' && explicit.preview_note.trim()
      ? explicit.preview_note.trim()
      : undefined;

  if (!previewNote && vrmUrl) {
    previewNote = `생성된 VRM · ${customAvatarName}`;
  } else if (!previewNote && (vrmaUrl || cameraTimeline || stageProduction)) {
    const parts: string[] = [];
    if (vrmaUrl) parts.push('VRMA 모션');
    if (cameraTimeline) parts.push(`카메라 ${cameraTimeline.cues.length}컷`);
    if (stageProduction || backdropUrl) parts.push('무대 연출');
    previewNote = parts.join(' · ');
  } else if (
    !previewNote &&
    typeof rawPersonaId === 'string' &&
    rawPersonaId.trim() &&
    !toValidPersona(rawPersonaId)
  ) {
    previewNote = `신규 페르소나 '${rawPersonaId.trim()}' (프리뷰 무대: ${HOLOBOX_PERSONA_LABELS[persona]})`;
  }

  const fit = explicit?.fit === 'contain' ? 'contain' : 'fill';
  const align =
    explicit?.align === 'center' || explicit?.align === 'broadcast' ? explicit.align : 'auto';
  const overlay = explicit?.overlay === true || explicit?.overlay === 1 || explicit?.overlay === '1';

  let initialAction: HoloboxEmbedConfig['initialAction'] = null;
  if (
    explicit?.initial_action === 'dance' ||
    explicit?.initial_action === 'dance-loop' ||
    explicit?.initial_action === 'speech'
  ) {
    initialAction = explicit.initial_action;
  } else if (
    !vrmUrl &&
    !vrmaUrl &&
    (categoryText.includes('춤') ||
      categoryText.includes('노래') ||
      titleText.includes('챌린지'))
  ) {
    initialAction = 'dance';
  }

  const explicitUrl =
    (typeof explicit?.embed_url === 'string' && explicit.embed_url.trim()) ||
    (typeof meta.holobox_embed_url === 'string' && meta.holobox_embed_url.trim()) ||
    undefined;

  const customChat = parseSampleChat(explicit?.sample_chat);

  return {
    embedUrl: explicitUrl,
    vrmUrl,
    customAvatarName,
    vrmaUrl,
    audioUrl,
    backdropUrl,
    cameraTimeline,
    cameraOptions,
    defaultCameraId,
    bodyFraming,
    stageProduction,
    productionId,
    persona,
    theme,
    personas: collectedPersonas,
    overlay,
    fit,
    align,
    initialAction,
    previewNote,
    sampleChat: customChat.length > 0 ? customChat : DEFAULT_SAMPLE_CHAT[persona],
  };
}

export function resolveHoloboxEmbedBaseUrl(params: {
  explicitUrl?: string;
  viewerHostname?: string;
  viewerProtocol?: string;
  configuredBaseUrl?: string;
}): string {
  const configured = params.configuredBaseUrl?.trim() || '';
  const viewerHost = (params.viewerHostname ?? '').trim().toLowerCase();
  const isHttpsViewer = params.viewerProtocol === 'https:';
  const isLocalViewer = viewerHost === 'localhost' || viewerHost === '127.0.0.1';

  const defaultBase =
    configured || (isLocalViewer && !isHttpsViewer ? 'http://127.0.0.1:4100/embed' : 'https://holobox.cchsv.me/embed');

  const rawExplicit = params.explicitUrl?.trim();
  if (!rawExplicit) {
    return defaultBase;
  }

  if (isHttpsViewer && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(rawExplicit)) {
    return defaultBase;
  }

  return rawExplicit;
}

export function buildHoloboxEmbedIframeSrc(
  config: HoloboxEmbedConfig,
  baseUrl: string,
): { src: string; targetOrigin: string } {
  const url = new URL(baseUrl);
  url.searchParams.set('persona', config.persona);
  url.searchParams.set('theme', config.theme);
  url.searchParams.set('overlay', config.overlay ? '1' : '0');
  url.searchParams.set('fit', config.fit);
  url.searchParams.set('align', config.align);
  if (config.productionId && !config.vrmUrl && !config.vrmaUrl && !config.stageProduction) {
    url.searchParams.set('production', config.productionId);
  } else if (config.vrmUrl) {
    url.searchParams.set('deferAvatar', '1');
    if (config.customAvatarName) {
      url.searchParams.set('avatarLabel', config.customAvatarName);
    }
  }
  return {
    src: url.toString(),
    targetOrigin: url.origin,
  };
}

export function buildHoloboxEmbedExternalHref(
  config: HoloboxEmbedConfig,
  baseUrl: string,
  viewerOrigin?: string,
): string {
  const url = new URL(baseUrl);
  url.searchParams.set('persona', config.persona);
  url.searchParams.set('theme', config.theme);
  url.searchParams.set('overlay', config.overlay ? '1' : '0');
  url.searchParams.set('fit', config.fit);
  url.searchParams.set('align', config.align);
  if (config.productionId) {
    url.searchParams.set('production', config.productionId);
  } else if (config.vrmUrl) {
    try {
      const resolvedVrm = viewerOrigin
        ? new URL(config.vrmUrl, viewerOrigin).toString()
        : config.vrmUrl;
      url.searchParams.set('vrm', resolvedVrm);
    } catch {
      url.searchParams.set('vrm', config.vrmUrl);
    }
    if (config.customAvatarName) {
      url.searchParams.set('avatarLabel', config.customAvatarName);
    }
  }
  return url.toString();
}

function stripMarkdown(line: string): string {
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^>\s+/, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .trim();
}

export function extractBullets(body: string | undefined, maxCount = 4): string[] {
  if (!body) return [];

  const rawLines = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('```') && !/^[-_=]{3,}$/.test(line));

  const explicitBullets: string[] = [];
  const plainLines: string[] = [];

  for (const line of rawLines) {
    if (/^([-*+]|\d+\.)\s+/.test(line)) {
      const cleaned = stripMarkdown(line);
      if (cleaned) explicitBullets.push(cleaned);
    } else if (!/^#{1,6}\s+/.test(line)) {
      const cleaned = stripMarkdown(line);
      if (cleaned) plainLines.push(cleaned);
    }
  }

  if (explicitBullets.length > 0) {
    return explicitBullets.slice(0, maxCount);
  }

  if (plainLines.length >= 2) {
    return plainLines.slice(0, maxCount);
  }

  const single = plainLines[0] ?? '';
  if (!single) return [];

  const sentences = single
    .split(/(?<=[.!?。])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return sentences.slice(0, maxCount);
}

function normalizeTag(value: string): string {
  const trimmed = value.trim().replace(/^#+/, '');
  return trimmed ? `#${trimmed}` : '';
}

export function extractTags(
  artifact: ArtifactPayload | null | undefined,
  inputs: Record<string, unknown> | undefined,
  maxCount = 4,
): string[] {
  const candidates: string[] = [];

  const pushUnknown = (val: unknown) => {
    if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string') candidates.push(item);
      }
    } else if (typeof val === 'string') {
      for (const part of val.split(/[,，]/)) {
        candidates.push(part);
      }
    }
  };

  if (artifact?.metadata) {
    pushUnknown(artifact.metadata.tags);
    pushUnknown(artifact.metadata.keywords);
    pushUnknown(artifact.metadata.hashtags);
  }

  if (inputs) {
    pushUnknown(inputs.tags);
    pushUnknown(inputs.keywords);
    pushUnknown(inputs.hashtags);
  }

  if (candidates.length === 0 && artifact?.body) {
    const matches = artifact.body.match(/#[가-힣A-Za-z0-9_]+/g) ?? [];
    candidates.push(...matches);
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    const tag = normalizeTag(raw);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      unique.push(tag);
    }
    if (unique.length >= maxCount) break;
  }
  return unique;
}

export function extractMediaImages(
  artifact: ArtifactPayload | null | undefined,
): { url: string; caption: string }[] {
  if (!artifact?.media?.length) return [];
  return artifact.media
    .filter((m) => m.type === 'image' && Boolean(m.url))
    .map((m) => ({ url: m.url, caption: m.caption || '' }));
}

export function extractThumbnailUrl(artifact: ArtifactPayload | null | undefined): string | null {
  return extractMediaImages(artifact)[0]?.url ?? null;
}

/** Instagram 과 Meta CDN 계통 호스트 (릴스 직링크 · 공식 임베드 양쪽을 잡는다). */
const INSTAGRAM_HOST_RE =
  /(?:^|\.)(?:instagram\.com|cdninstagram\.com|cdn\.fallback-instagram\.com|ig\.me|fbcdn\.net)$/i;

function hostOfUrl(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/** Instagram · Meta CDN 에서 직접 서빙하는 미디어(썸네일 포함)인지. */
export function isInstagramHosted(item: MediaItem | null | undefined): boolean {
  if (!item?.url) return false;
  const host = hostOfUrl(item.url);
  return Boolean(host && INSTAGRAM_HOST_RE.test(host));
}

/**
 * Kok 안에서 자체 재생하는 Instagram 릴스 미디어인지.
 * Apify 가 준 릴스 직링크(video)와 인스타그램 공식 임베드 URL(embed)을 함께 잡는다.
 */
export function isInstagramReelMedia(item: MediaItem | null | undefined): boolean {
  if (!item) return false;
  return (item.type === 'video' || item.type === 'embed') && isInstagramHosted(item);
}

/**
 * 릴스 미디어 캡션 앞머리에 넣어 둔 제작자 아이디.
 * 화면에는 캡션 전문 대신 이 식별자만 남긴다(영상 영역만 보여주기 위해).
 */
export function mediaOwnerHandle(item: MediaItem | null | undefined): string | null {
  const match = item?.caption?.match(/@([A-Za-z0-9._]{2,})/);
  return match?.[1] ?? null;
}

/**
 * 옛 릴스는 캡션까지 띄우는 `/embed/captioned/` 주소로 등록돼 있다.
 * 임베드 내부는 cross-origin 이라 우리가 지울 수 없으니, 캡션 없는 주소로 바꿔 재생 면적만 남긴다.
 */
export function instagramEmbedWithoutCaption(url: string): string {
  return url.replace(/\/embed\/(?:captioned|captions)\/?/i, '/embed/');
}

/**
 * 릴스 직링크가 죽었을 때(서명 URL 은 수 시간~수일이면 만료된다) 열 원본 페이지.
 * mp4 직링크에는 원본 주소가 없으므로 n8n 이 캡션 끝에 남긴 `원본 <shortcode>` 마커를 되찾고,
 * 옛 릴스(공식 임베드 URL)는 임베드 주소에서 shortcode 를 복원한다.
 */
export function reelSourcePageUrl(item: MediaItem | null | undefined): string | null {
  if (!item?.url) return null;
  const pageUrl = (shortcode: string) => `https://www.instagram.com/reel/${shortcode}/`;
  const fromOwnUrl = item.url.match(/instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/i);
  if (fromOwnUrl?.[1]) return pageUrl(fromOwnUrl[1]);
  const caption = item.caption ?? '';
  const fromCaptionUrl = caption.match(/instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/i);
  if (fromCaptionUrl?.[1]) return pageUrl(fromCaptionUrl[1]);
  const fromMarker = caption.match(/원본[:\s]+([A-Za-z0-9_-]{8,15})/);
  return fromMarker?.[1] ? pageUrl(fromMarker[1]) : null;
}

export function extractSourceLinks(
  artifact: ArtifactPayload | null | undefined,
): SourceLinkItem[] {
  const raw = artifact?.metadata?.source_links;
  if (!Array.isArray(raw)) return [];

  const links: SourceLinkItem[] = [];
  const seen = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);

    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const type = typeof obj.type === 'string' && obj.type.trim() ? obj.type.trim() : '링크';
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : undefined;
    const category =
      typeof obj.category === 'string' && obj.category.trim() ? obj.category.trim() : undefined;
    const source =
      typeof obj.source === 'string' && obj.source.trim() ? obj.source.trim() : undefined;
    const stats =
      typeof obj.stats === 'string' && obj.stats.trim() && obj.stats.trim() !== '-'
        ? obj.stats.trim()
        : undefined;
    const contentSource =
      typeof obj.content_source === 'string' && obj.content_source.trim()
        ? obj.content_source.trim()
        : undefined;

    links.push({
      id,
      type,
      category,
      title: title || url,
      source,
      stats,
      contentSource,
      url,
    });
  }

  return links;
}

export function extractRigViewer(
  artifact: ArtifactPayload | null | undefined,
): RigViewerConfig | null {
  const raw = artifact?.metadata?.rig_viewer;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const videoUrl = typeof obj.video_url === 'string' ? obj.video_url.trim() : '';
  const rigDataUrl = typeof obj.rig_data_url === 'string' ? obj.rig_data_url.trim() : '';
  if (!videoUrl || !rigDataUrl) return null;

  const optStr = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v.trim() : undefined;
  const optNum = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  const rawMode = optStr(obj.rig_mode)?.toLowerCase();
  const defaultRigMode: 'both' | 'body' | 'face' =
    rawMode === 'body' || rawMode === 'face' ? rawMode : 'both';

  const topExpressions: RigExpressionStat[] = [];
  if (Array.isArray(obj.top_expressions)) {
    for (const entry of obj.top_expressions) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const key = optStr(e.key);
      if (!key) continue;
      topExpressions.push({
        key,
        label: optStr(e.label) ?? key,
        peak: Math.max(0, Math.min(1, optNum(e.peak, 0))),
        avg: Math.max(0, Math.min(1, optNum(e.avg, 0))),
      });
    }
  }

  const bpmRaw = typeof obj.estimated_bpm === 'number' && Number.isFinite(obj.estimated_bpm) && obj.estimated_bpm > 0
    ? Math.round(obj.estimated_bpm)
    : undefined;

  return {
    videoUrl,
    audioUrl: optStr(obj.audio_url),
    thumbnailUrl: optStr(obj.thumbnail_url),
    rigDataUrl,
    vrmaUrl: optStr(obj.vrma_url),
    bvhUrl: optStr(obj.bvh_url),
    sourceUrl: optStr(obj.source_url),
    title: optStr(obj.title) ?? artifact?.title ?? '쇼츠 리깅 비교',
    channel: optStr(obj.channel),
    durationSec: Math.max(0, optNum(obj.duration_sec, 0)),
    fps: Math.max(1, Math.min(60, Math.round(optNum(obj.fps, 24)))),
    frameCount: Math.max(0, Math.round(optNum(obj.frame_count, 0))),
    width: Math.max(1, Math.round(optNum(obj.width, 540))),
    height: Math.max(1, Math.round(optNum(obj.height, 960))),
    hasBody: obj.has_body !== false,
    hasFace: obj.has_face !== false,
    bodyDetectionRate: Math.max(0, Math.min(1, optNum(obj.body_detection_rate, 0))),
    faceDetectionRate: Math.max(0, Math.min(1, optNum(obj.face_detection_rate, 0))),
    estimatedBpm: bpmRaw,
    defaultRigMode,
    topExpressions,
  };
}

export function buildCardPreview(
  source: { title: string; source_name: string; inputs: Record<string, unknown> },
  artifact: ArtifactPayload | null | undefined,
  maxBullets = 4,
): CardPreviewData {
  const metaCategory =
    artifact?.metadata && typeof artifact.metadata.category === 'string'
      ? artifact.metadata.category.trim()
      : '';

  const category = metaCategory || source.source_name || '컨텐츠';
  const title = artifact?.title?.trim() || source.title;
  const mediaImages = extractMediaImages(artifact);
  const rigViewer = extractRigViewer(artifact);
  const thumbnailUrl = mediaImages[0]?.url ?? rigViewer?.thumbnailUrl ?? null;
  const bullets = extractBullets(artifact?.body, maxBullets);
  const tags = extractTags(artifact, source.inputs);
  const holoboxEmbed = rigViewer ? null : extractHoloboxEmbed(source, artifact);
  const platforms = detectPlatforms({
    sourceName: source.source_name,
    category,
    tags: tags.map((tag) => tag.replace(/^#+/, '')),
    metadata: artifact?.metadata,
    mediaUrls: (artifact?.media ?? []).map((m) => m.url),
  });

  return {
    category,
    title,
    thumbnailUrl,
    mediaImages,
    bullets,
    tags,
    platforms,
    holoboxEmbed,
    rigViewer,
  };
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return '';

  const diffMs = now.getTime() - timestamp;
  const diffMin = Math.floor(diffMs / 60_000);

  if (diffMin < 1) return '방금 전';
  if (diffMin < 60) return `${diffMin}분 전`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}시간 전`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '어제';
  if (diffDays < 30) return `${diffDays}일 전`;

  return new Date(iso).toLocaleDateString('ko-KR');
}

export function formatSavedDateLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86_400_000);

  if (dayDiff <= 0) return '오늘 저장';
  if (dayDiff === 1) return '어제 저장';
  if (dayDiff < 30) return `${dayDiff}일 전 저장`;
  return `${date.toLocaleDateString('ko-KR')} 저장`;
}
