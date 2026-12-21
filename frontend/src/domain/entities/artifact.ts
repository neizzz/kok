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
  bullets: string[];
  tags: string[];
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

export function extractThumbnailUrl(artifact: ArtifactPayload | null | undefined): string | null {
  if (!artifact?.media?.length) return null;
  const img = artifact.media.find((m) => m.type === 'image' && m.url);
  return img?.url ?? null;
}

export function buildCardPreview(
  source: { title: string; blueprint_name: string; inputs: Record<string, unknown> },
  artifact: ArtifactPayload | null | undefined,
  maxBullets = 4,
): CardPreviewData {
  const metaCategory =
    artifact?.metadata && typeof artifact.metadata.category === 'string'
      ? artifact.metadata.category.trim()
      : '';

  const category = metaCategory || source.blueprint_name || '컨텐츠';
  const title = artifact?.title?.trim() || source.title;
  const thumbnailUrl = extractThumbnailUrl(artifact);
  const bullets = extractBullets(artifact?.body, maxBullets);
  const tags = extractTags(artifact, source.inputs);

  return {
    category,
    title,
    thumbnailUrl,
    bullets,
    tags,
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
