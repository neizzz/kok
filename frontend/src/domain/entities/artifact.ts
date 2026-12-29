export interface MediaItem {
  type: 'image' | 'video' | 'audio' | 'file';
  url: string;
  caption: string;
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
  holoboxEmbed: HoloboxEmbedConfig | null;
}

export type HoloboxPersonaId = 'vivi' | 'ttori' | 'bongpro';

export interface HoloboxOverlayChatMessage {
  displayName: string;
  text: string;
  amountKrw?: number;
}

export interface HoloboxEmbedConfig {
  embedUrl?: string;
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

  const hasGeneratedImage = Array.isArray(artifact?.media)
    ? artifact.media.some((m) => m.type === 'image' && Boolean(m.url))
    : false;
  if (!explicit && hasGeneratedImage) {
    return null;
  }

  const isHoloboxRelated =
    Boolean(explicit) ||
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

  const theme: HoloboxPersonaId = toValidPersona(explicit?.theme) ?? persona;

  let previewNote: string | undefined =
    typeof explicit?.preview_note === 'string' && explicit.preview_note.trim()
      ? explicit.preview_note.trim()
      : undefined;

  if (!previewNote && typeof rawPersonaId === 'string' && rawPersonaId.trim() && !toValidPersona(rawPersonaId)) {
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
    categoryText.includes('춤') ||
    categoryText.includes('노래') ||
    titleText.includes('챌린지')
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
  return {
    src: url.toString(),
    targetOrigin: url.origin,
  };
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
  const thumbnailUrl = mediaImages[0]?.url ?? null;
  const bullets = extractBullets(artifact?.body, maxBullets);
  const tags = extractTags(artifact, source.inputs);
  const holoboxEmbed = extractHoloboxEmbed(source, artifact);

  return {
    category,
    title,
    thumbnailUrl,
    mediaImages,
    bullets,
    tags,
    holoboxEmbed,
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
