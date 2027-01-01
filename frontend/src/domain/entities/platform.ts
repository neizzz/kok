/**
 * 피드 카드의 텍스트 태그를 대체하는 플랫폼 식별 로직.
 * 카테고리 · 태그 · 원본 링크 URL 등에서 어떤 플랫폼에서 온 피드인지 뽑아낸다.
 */
export type PlatformId =
  | 'youtube'
  | 'instagram'
  | 'tiktok'
  | 'google'
  | 'x'
  | 'facebook'
  | 'naver'
  | 'web';

export const PLATFORM_LABELS: Record<PlatformId, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  google: 'Google',
  x: 'X (Twitter)',
  facebook: 'Facebook',
  naver: '네이버',
  web: '웹',
};

const PLATFORM_ORDER: readonly PlatformId[] = [
  'youtube',
  'instagram',
  'tiktok',
  'google',
  'x',
  'facebook',
  'naver',
  'web',
];

interface PlatformRule {
  id: PlatformId;
  /** 원본 링크/미디어 URL 에서 맞는 호스트·경로 */
  url?: RegExp;
  /** 카테고리 · 태그 · 소스명 등에서 맞는 키워드 */
  text?: RegExp;
}

const PLATFORM_RULES: readonly PlatformRule[] = [
  { id: 'youtube', url: /youtube\.com|youtu\.be/i, text: /유튜브|쇼츠|\bshorts\b|\byoutube\b/i },
  { id: 'instagram', url: /instagram\.com|ig\.me|cdninstagram\.com/i, text: /인스타|릴스|\breels?\b|\binstagram\b/i },
  { id: 'tiktok', url: /tiktok\.com/i, text: /틱톡|\btiktok\b/i },
  { id: 'google', url: /google\.(?:com|kr)/i, text: /구글|\bgoogle\b|트렌드|\btrends?\b/i },
  { id: 'x', url: /(?:\/\/|\.)(?:x\.com|twitter\.com)(?:\/|$)/i, text: /트위터|\btwitter\b/i },
  { id: 'facebook', url: /facebook\.com|fb\.com|fbcdn\.net/i, text: /페이스북|\bfacebook\b/i },
  { id: 'naver', url: /(?:\.)naver\.com|blog\.naver/i, text: /네이버|\bnaver\b/i },
];

/** n8n 이 내려준 source_status 값 중 "실제로 수집 실패/생략" 상태 */
const INACTIVE_SOURCE_STATUS_RE = /^(?:missing|skipped|error|needs|disabled|none|-)/i;

/** source_status 키(예: google · youtube · tiktok · reels) → 플랫폼 */
function platformFromSourceStatusKey(key: string): PlatformId | null {
  const k = key.toLowerCase();
  if (/youtube|yt/.test(k)) return 'youtube';
  if (/tiktok/.test(k)) return 'tiktok';
  if (/insta|reels?/.test(k)) return 'instagram';
  if (/google|trends?/.test(k)) return 'google';
  if (/x$|twitter/.test(k)) return 'x';
  if (/facebook|fb/.test(k)) return 'facebook';
  if (/naver/.test(k)) return 'naver';
  return null;
}

function collectSourceStatusPlatforms(sourceStatus: unknown): PlatformId[] {
  if (!sourceStatus || typeof sourceStatus !== 'object' || Array.isArray(sourceStatus)) return [];
  const found: PlatformId[] = [];
  for (const [key, value] of Object.entries(sourceStatus as Record<string, unknown>)) {
    const platform = platformFromSourceStatusKey(key);
    if (!platform) continue;
    const status = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (status && INACTIVE_SOURCE_STATUS_RE.test(status)) continue;
    found.push(platform);
  }
  return found;
}

function collectUrlStrings(metadata: Record<string, unknown> | undefined): string[] {
  const urls: string[] = [];
  const rawLinks = metadata?.source_links;
  if (Array.isArray(rawLinks)) {
    for (const entry of rawLinks) {
      if (entry && typeof entry === 'object' && typeof (entry as { url?: unknown }).url === 'string') {
        urls.push((entry as { url: string }).url);
      }
    }
  }
  const direct = metadata?.source_url;
  if (typeof direct === 'string' && direct.trim()) urls.push(direct);
  return urls;
}

export interface PlatformSignals {
  sourceName?: string;
  category?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  mediaUrls?: string[];
}

/** 텍스트·URL·source_status 신호에서 나타난 플랫폼을 중복 없이 고정 순서로 정리한다. */
export function detectPlatforms(signals: PlatformSignals, maxCount = 4): PlatformId[] {
  const texts = [signals.sourceName ?? '', signals.category ?? '', ...(signals.tags ?? [])]
    .join(' ')
    .toLowerCase();
  const urls = [...collectUrlStrings(signals.metadata), ...(signals.mediaUrls ?? [])]
    .join(' ')
    .toLowerCase();

  const found = new Set<PlatformId>(collectSourceStatusPlatforms(signals.metadata?.source_status));
  for (const rule of PLATFORM_RULES) {
    if ((rule.url && rule.url.test(urls)) || (rule.text && rule.text.test(texts))) {
      found.add(rule.id);
    }
  }
  return PLATFORM_ORDER.filter((id) => found.has(id)).slice(0, maxCount);
}
