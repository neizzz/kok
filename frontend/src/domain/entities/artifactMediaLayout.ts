import {
  isInstagramHosted,
  isInstagramReelMedia,
  type MediaItem,
} from './artifact.ts';

export interface ContextualContentSegment {
  kind: 'markdown' | 'section' | 'list-item';
  headingMarkdown?: string;
  markdown: string;
  images: MediaItem[];
}

export interface ArtifactMediaLayout {
  segments: ContextualContentSegment[];
  /** 본문의 어느 항목에도 붙이지 못한 이미지·영상·임베드 플레이어. */
  unmatchedMedia: MediaItem[];
  /** 컨텍스트 매칭 대상이 아닌 미디어(오디오·파일·URL 이 없는 항목). */
  nonImageMedia: MediaItem[];
}

/** 화면에 그려지는 한 덩어리: 일반 세그먼트 또는 이어 붙은 릴스 모음. */
export type ContextualRenderUnit =
  | { key: string; kind: 'segment'; segment: ContextualContentSegment }
  | { key: string; kind: 'reel-gallery'; images: MediaItem[] };

interface SectionChunk {
  kind: 'text' | 'list-item';
  lines: string[];
  rawText: string;
}

interface ParsedSection {
  headingLine: string | null;
  bodyLines: string[];
  chunks: SectionChunk[];
  rawText: string;
  isIntro: boolean;
  isAppendix: boolean;
}

interface ImageSignals {
  youtubeId: string | null;
  variantNumber: string | null;
  seed: string | null;
  handle: string | null;
  normalizedCore: string;
  tokens: string[];
}

const APPENDIX_HEADING_RE =
  /(원본\s*링크\s*모음|참고\s*링크|수집\s*·?\s*심층\s*추출\s*현황|수집\s*소스\s*현황|부록)/i;

const STOP_TOKENS = new Set([
  '이미지',
  '사진',
  '참고',
  '보기',
  '다운로드',
  '영상',
  '기사',
  '링크',
  '원본',
  'comfyui',
  'seed',
  'youtube',
  'shorts',
  'reels',
  'tiktok',
  'google',
  'http',
  'https',
  'www',
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ㅣ/g, '|')
    .replace(/[^0-9a-z가-힣@]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string): string[] {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  const unique = new Set<string>();
  for (const part of normalized.split(' ')) {
    const clean = part.replace(/^@+/, '');
    if (clean.length < 2) continue;
    if (/^\d+$/.test(clean) && clean.length < 4) continue;
    if (STOP_TOKENS.has(clean)) continue;
    unique.add(clean);
  }
  return Array.from(unique);
}

function stripLeadingPlatformTag(caption: string): string {
  return caption.replace(/^\[(?:YouTube|Shorts|Reels|TikTok|Google)\]\s*/i, '').trim();
}

function stripTrailingSourceParen(caption: string): string {
  const match = caption.match(/^(.+?)\s*\(([^()]{1,36})\)\s*$/);
  if (!match) return caption;
  const prefix = match[1].trim();
  const parenContent = match[2].trim();
  if (!prefix || prefix.length < 2) return caption;
  // 괄호가 제목 내부 대괄호의 일부라면 제거하지 않는다.
  if (prefix.endsWith('[') || parenContent.includes('seed')) return prefix;
  return prefix;
}

function extractImageSignals(item: MediaItem): ImageSignals {
  const url = item.url || '';
  const caption = stripLeadingPlatformTag(item.caption || '');

  const ytMatch = url.match(
    /(?:i\.ytimg\.com\/vi(?:_webp)?\/|img\.youtube\.com\/vi\/)([A-Za-z0-9_-]{11})/i,
  );
  const variantMatch = caption.match(/시안\s*#?(\d+)/i);
  const seedMatch = caption.match(/seed\s*[:=]?\s*(\d{4,})/i);
  const handleMatch = caption.match(/@([A-Za-z0-9._]{2,})/);

  const coreCaption = stripTrailingSourceParen(caption);
  const normalizedCore = normalizeText(coreCaption);
  const tokens = tokenize(caption);

  return {
    youtubeId: ytMatch ? ytMatch[1] : null,
    variantNumber: variantMatch ? variantMatch[1] : null,
    seed: seedMatch ? seedMatch[1] : null,
    handle: handleMatch ? `@${handleMatch[1].toLowerCase()}` : null,
    normalizedCore,
    tokens,
  };
}

function isAlreadyEmbeddedInMarkdown(body: string, imageUrl: string): boolean {
  const escaped = imageUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`!\\[[^\\]]*\\]\\(\\s*${escaped}\\s*\\)`).test(body);
}

function parseBodyChunks(bodyLines: string[]): SectionChunk[] {
  const chunks: SectionChunk[] = [];
  let inFence = false;
  let fenceMarker = '';
  let currentText: string[] = [];

  const flushText = () => {
    if (currentText.length === 0) return;
    chunks.push({
      kind: 'text',
      lines: currentText,
      rawText: currentText.join('\n'),
    });
    currentText = [];
  };

  for (let i = 0; i < bodyLines.length; i++) {
    const line = bodyLines[i];
    const fenceMatch = line.match(/^\s*(```|~~~)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fenceMatch[1];
      } else if (fenceMatch[1] === fenceMarker) {
        inFence = false;
        fenceMarker = '';
      }
      currentText.push(line);
      continue;
    }

    if (inFence) {
      currentText.push(line);
      continue;
    }

    const isTopLevelListItem = /^(?:[-*+]|\d+\.)\s+/.test(line);
    if (isTopLevelListItem) {
      flushText();
      const itemLines: string[] = [line];
      while (i + 1 < bodyLines.length) {
        const next = bodyLines[i + 1];
        // 들여쓰기된 하위 항목·설명 줄은 현재 리스트 항목에 포함시킨다.
        if (/^(?:\s{2,}|\t)\S/.test(next)) {
          itemLines.push(next);
          i += 1;
        } else {
          break;
        }
      }
      chunks.push({
        kind: 'list-item',
        lines: itemLines,
        rawText: itemLines.join('\n'),
      });
      continue;
    }

    currentText.push(line);
  }

  flushText();
  return chunks;
}

function parseMarkdownSections(body: string): ParsedSection[] {
  const lines = body.split(/\r?\n/);
  const rawSections: Array<{ headingLine: string | null; bodyLines: string[] }> = [];

  let inFence = false;
  let fenceMarker = '';
  let current: { headingLine: string | null; bodyLines: string[] } = {
    headingLine: null,
    bodyLines: [],
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```|~~~)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fenceMatch[1];
      } else if (fenceMatch[1] === fenceMarker) {
        inFence = false;
        fenceMarker = '';
      }
      current.bodyLines.push(line);
      continue;
    }

    if (!inFence && /^#{1,6}\s+/.test(line)) {
      if (current.headingLine !== null || current.bodyLines.some((l) => l.trim().length > 0)) {
        rawSections.push(current);
      }
      current = { headingLine: line, bodyLines: [] };
      continue;
    }

    current.bodyLines.push(line);
  }

  if (current.headingLine !== null || current.bodyLines.some((l) => l.trim().length > 0)) {
    rawSections.push(current);
  }

  const hasAnyHeading = rawSections.some((s) => s.headingLine !== null);

  return rawSections.map((s) => {
    const headingText = s.headingLine ?? '';
    const bodyText = s.bodyLines.join('\n');
    return {
      headingLine: s.headingLine,
      bodyLines: s.bodyLines,
      chunks: parseBodyChunks(s.bodyLines),
      rawText: headingText ? `${headingText}\n${bodyText}` : bodyText,
      isIntro: s.headingLine === null && hasAnyHeading,
      isAppendix: headingText ? APPENDIX_HEADING_RE.test(headingText) : false,
    };
  });
}

function hasVariantConflict(signals: ImageSignals, rawText: string): boolean {
  if (!signals.variantNumber) return false;
  const matches = Array.from(rawText.matchAll(/시안\s*#?(\d+)/gi)).map((m) => m[1]);
  if (matches.length === 0) return false;
  return !matches.includes(signals.variantNumber);
}

function scoreHeadingAffinity(signals: ImageSignals, headingLine: string | null): number {
  if (!headingLine) return 0;
  if (hasVariantConflict(signals, headingLine)) return 0;

  const normalizedHeading = normalizeText(headingLine);
  let score = 0;

  if (signals.variantNumber && new RegExp(`시안\\s*#?${signals.variantNumber}(?!\\d)`, 'i').test(headingLine)) {
    score += 120;
  }
  if (signals.youtubeId && headingLine.includes(signals.youtubeId)) {
    score += 100;
  }
  if (signals.handle && headingLine.toLowerCase().includes(signals.handle)) {
    score += 90;
  }
  if (signals.normalizedCore.length >= 4 && normalizedHeading.includes(signals.normalizedCore)) {
    score += 95;
  } else if (
    signals.normalizedCore.length >= 16 &&
    normalizedHeading.includes(signals.normalizedCore.slice(0, 16))
  ) {
    score += 70;
  }

  if (signals.tokens.length > 0) {
    let matched = 0;
    let strongSingle = false;
    for (const token of signals.tokens) {
      if (normalizedHeading.includes(token)) {
        matched += 1;
        if (token.length >= 4) strongSingle = true;
      }
    }
    if (matched >= 2 || strongSingle) {
      score += Math.round((matched / signals.tokens.length) * 45 + Math.min(matched, 4) * 6);
    }
  }

  return score;
}

function scoreTextMatch(
  signals: ImageSignals,
  rawText: string,
  headingLine: string | null,
  contextMultiplier: number,
): number {
  if (!rawText.trim()) return 0;
  if (hasVariantConflict(signals, rawText)) return 0;

  const normalizedText = normalizeText(rawText);
  const normalizedHeading = headingLine ? normalizeText(headingLine) : '';

  let score = 0;
  let hasStrongSignal = false;

  if (signals.variantNumber && new RegExp(`시안\\s*#?${signals.variantNumber}(?!\\d)`, 'i').test(rawText)) {
    score += 130;
    hasStrongSignal = true;
  }
  if (signals.seed && rawText.includes(signals.seed)) {
    score += 110;
    hasStrongSignal = true;
  }
  if (signals.youtubeId && rawText.includes(signals.youtubeId)) {
    score += 110;
    hasStrongSignal = true;
  }
  if (signals.handle && rawText.toLowerCase().includes(signals.handle)) {
    score += 95;
    hasStrongSignal = true;
  }

  if (signals.normalizedCore.length >= 4) {
    if (normalizedHeading && normalizedHeading.includes(signals.normalizedCore)) {
      score += 95;
      hasStrongSignal = true;
    } else if (normalizedText.includes(signals.normalizedCore)) {
      score += 75;
      hasStrongSignal = true;
    } else if (signals.normalizedCore.length >= 16) {
      const prefix = signals.normalizedCore.slice(0, 16);
      if (normalizedHeading && normalizedHeading.includes(prefix)) {
        score += 70;
        hasStrongSignal = true;
      } else if (normalizedText.includes(prefix)) {
        score += 55;
        hasStrongSignal = true;
      }
    }
  }

  if (signals.tokens.length > 0) {
    let matched = 0;
    let headingMatched = 0;
    let specificHeadingHit = false;
    for (const token of signals.tokens) {
      if (normalizedText.includes(token)) {
        matched += 1;
        if (normalizedHeading && normalizedHeading.includes(token)) {
          headingMatched += 1;
          if (token.length >= 4) specificHeadingHit = true;
        }
      }
    }

    const coverage = matched / signals.tokens.length;
    const passesTokenGate =
      hasStrongSignal ||
      matched >= 3 ||
      (matched >= 2 && coverage >= 0.35) ||
      (specificHeadingHit && matched >= 1 && coverage >= 0.25);

    if (passesTokenGate && matched > 0) {
      score += Math.round(coverage * 50 + Math.min(matched, 6) * 6 + headingMatched * 8);
    }
  }

  return Math.round(score * contextMultiplier);
}

const MIN_MATCH_SCORE = 30;

/** 본문 항목과 나란히 붙이는 미디어 종류. 릴스 영상도 자기 항목에 붙여 보여준다. */
function isContextualMediaType(type: MediaItem['type']): boolean {
  return type === 'image' || type === 'embed' || type === 'video';
}

export function buildContextualMediaLayout(
  body: string,
  media: MediaItem[] | undefined,
): ArtifactMediaLayout {
  const allMedia = Array.isArray(media) ? media : [];
  // 이미지 · 임베드 플레이어 · 영상(예: Instagram 릴스)은 본문 항목과 컨텍스트 매칭 대상으로 함께 둔다.
  const contextualMedia = allMedia.filter(
    (m) =>
      isContextualMediaType(m.type) &&
      Boolean(m.url) &&
      (m.type !== 'image' || !isAlreadyEmbeddedInMarkdown(body, m.url)),
  );
  const nonImageMedia = allMedia.filter((m) => !(isContextualMediaType(m.type) && m.url));

  if (!body.trim() || contextualMedia.length === 0) {
    return {
      segments: body.trim() ? [{ kind: 'markdown', markdown: body, images: [] }] : [],
      unmatchedMedia: contextualMedia,
      nonImageMedia,
    };
  }

  const sections = parseMarkdownSections(body);
  const sectionImages = new Map<number, MediaItem[]>();
  const chunkImages = new Map<string, MediaItem[]>();
  const unmatchedMedia: MediaItem[] = [];

  for (const image of contextualMedia) {
    const signals = extractImageSignals(image);

    let bestTarget:
      | { kind: 'section'; sectionIdx: number; score: number }
      | { kind: 'list-item'; sectionIdx: number; chunkIdx: number; score: number }
      | null = null;

    for (let sIdx = 0; sIdx < sections.length; sIdx++) {
      const section = sections[sIdx];
      const multiplier = section.isAppendix ? 0.25 : section.isIntro ? 0.55 : 1.0;

      const sectionScore = scoreTextMatch(signals, section.rawText, section.headingLine, multiplier);
      const headingAffinity = scoreHeadingAffinity(signals, section.headingLine);

      // 섹션 제목 자체가 이미지와 직접 관련 있으면 해당 섹션 전체에 이미지를 배치한다.
      if (sectionScore >= MIN_MATCH_SCORE && (!bestTarget || sectionScore > bestTarget.score)) {
        bestTarget = { kind: 'section', sectionIdx: sIdx, score: sectionScore };
      }

      // 목록형 섹션(제목이 개별 항목을 가리키지 않음)이라면 개별 리스트 항목에 매칭한다.
      if (headingAffinity < 25) {
        for (let cIdx = 0; cIdx < section.chunks.length; cIdx++) {
          const chunk = section.chunks[cIdx];
          if (chunk.kind !== 'list-item') continue;

          const itemScore = scoreTextMatch(signals, chunk.rawText, null, multiplier);
          // 같은 섹션 내에서 개별 항목이 섹션 점수의 80% 이상을 설명하면 항목 단위로 붙인다.
          const isBetterThanCurrent =
            itemScore >= MIN_MATCH_SCORE &&
            (!bestTarget ||
              itemScore > bestTarget.score ||
              (bestTarget.kind === 'section' &&
                bestTarget.sectionIdx === sIdx &&
                itemScore >= Math.round(bestTarget.score * 0.8)));

          if (isBetterThanCurrent) {
            bestTarget = { kind: 'list-item', sectionIdx: sIdx, chunkIdx: cIdx, score: itemScore };
          }
        }
      }
    }

    if (!bestTarget) {
      unmatchedMedia.push(image);
    } else if (bestTarget.kind === 'section') {
      const list = sectionImages.get(bestTarget.sectionIdx) ?? [];
      list.push(image);
      sectionImages.set(bestTarget.sectionIdx, list);
    } else {
      const key = `${bestTarget.sectionIdx}:${bestTarget.chunkIdx}`;
      const list = chunkImages.get(key) ?? [];
      list.push(image);
      chunkImages.set(key, list);
    }
  }

  const segments: ContextualContentSegment[] = [];
  let plainBuffer: string[] = [];

  const flushPlain = () => {
    const joined = plainBuffer.join('\n').trim();
    plainBuffer = [];
    if (joined) {
      segments.push({ kind: 'markdown', markdown: joined, images: [] });
    }
  };

  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const section = sections[sIdx];
    const attachedToSection = sectionImages.get(sIdx) ?? [];

    if (attachedToSection.length > 0) {
      flushPlain();
      // 항목별로 붙은 미디어도 이 섹션의 것이다. 함께 담지 않으면 화면에서 사라진다.
      const attachedToChunks = section.chunks.flatMap(
        (_, cIdx) => chunkImages.get(`${sIdx}:${cIdx}`) ?? [],
      );
      segments.push({
        kind: 'section',
        headingMarkdown: section.headingLine ?? undefined,
        markdown: section.bodyLines.join('\n').trim(),
        images: [...attachedToSection, ...attachedToChunks],
      });
      continue;
    }

    const hasMatchedChunk = section.chunks.some((_, cIdx) => chunkImages.has(`${sIdx}:${cIdx}`));
    if (!hasMatchedChunk) {
      if (section.headingLine !== null) plainBuffer.push(section.headingLine);
      plainBuffer.push(...section.bodyLines);
      continue;
    }

    if (section.headingLine !== null) {
      plainBuffer.push(section.headingLine);
    }
    for (let cIdx = 0; cIdx < section.chunks.length; cIdx++) {
      const chunk = section.chunks[cIdx];
      const attachedToChunk = chunkImages.get(`${sIdx}:${cIdx}`) ?? [];
      if (attachedToChunk.length > 0) {
        flushPlain();
        segments.push({
          kind: 'list-item',
          markdown: chunk.lines.join('\n').trim(),
          images: attachedToChunk,
        });
      } else {
        plainBuffer.push(...chunk.lines);
      }
    }
  }

  flushPlain();

  return {
    segments,
    unmatchedMedia,
    nonImageMedia,
  };
}

/** Kok 안에서 자체 재생하는 릴스 직링크 영상인지 (공식 임베드 iframe 은 해당하지 않는다). */
function isReelVideo(item: MediaItem): boolean {
  return item.type === 'video' && isInstagramReelMedia(item);
}

/**
 * 릴스 세그먼트는 '영상 영역만' 보여준다: 항목에 릴스 영상이 붙으면 같은 항목의
 * 캡션 · 통계 본문(text)을 화면에서 걷어낸다 (릴스마다 caption 이 본문 1 줄과 같아 중복이다).
 * 본문 텍스트와 매칭 신호 자체는 layout 에 남으므로 순서와 나머지 섹션은 그대로 그려진다.
 * (직링크가 없는 옛 릴스 = 공식 임베드 항목은 본문이 유일한 정보 원천이라 건드리지 않는다)
 */
export function showsVideoAreaOnly(images: MediaItem[]): boolean {
  return images.some(isReelVideo);
}

/**
 * 본문 세그먼트를 화면에 그릴 단위로 묶는다.
 * 릴스 항목은 카드마다 본문이 없어지므로 이어 붙은 항목을 한 갤러리로 합친다
 * (항목당 카드 한 칸이면 릴스 10건에 스크롤이 끝없이 길어진다).
 */
export function groupContextualUnits(segments: ContextualContentSegment[]): ContextualRenderUnit[] {
  const units: ContextualRenderUnit[] = [];

  segments.forEach((segment, idx) => {
    const isReelItem = segment.kind === 'list-item' && showsVideoAreaOnly(segment.images);
    if (!isReelItem) {
      units.push({ key: `segment-${idx}`, kind: 'segment', segment });
      return;
    }
    // 영상 먼저 두고, 같은 릴스의 정지화면(인스타 썸네일)은 영상에 이미 담겨 있으므로 걷어낸다.
    const sorted = [...segment.images].sort(
      (a, b) => Number(isReelVideo(b)) - Number(isReelVideo(a)),
    );
    const hasReelVideo = sorted.some(isReelVideo);
    const reelsFirst = sorted.filter(
      (m) => !(hasReelVideo && m.type === 'image' && isInstagramHosted(m)),
    );
    const last = units[units.length - 1];
    if (last && last.kind === 'reel-gallery') last.images.push(...reelsFirst);
    else units.push({ key: `reels-${idx}`, kind: 'reel-gallery', images: reelsFirst });
  });

  return units;
}
