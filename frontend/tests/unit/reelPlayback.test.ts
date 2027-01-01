import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  instagramEmbedWithoutCaption,
  isInstagramHosted,
  isInstagramReelMedia,
  mediaOwnerHandle,
  reelSourcePageUrl,
  type MediaItem,
} from '../../src/domain/entities/artifact.ts';
import {
  buildContextualMediaLayout,
  groupContextualUnits,
  showsVideoAreaOnly,
} from '../../src/domain/entities/artifactMediaLayout.ts';

const reelMedia = (over: Partial<MediaItem> = {}): MediaItem => ({
  type: 'video',
  url: 'https://scontent-icx1-1.cdninstagram.com/o1/mp4/video.mp4?oe=9999',
  caption: '@kim 릴스 · 재생 1,200 · 신상 디저트 리뷰 · 원본 Cabc123DEFg',
  ...over,
});

describe('Instagram 릴스 미디어 판별과 원문 주소', () => {
  it('직링크(video)와 공식 임베드(embed)는 자체 재생 대상이다', () => {
    assert.equal(isInstagramReelMedia(reelMedia()), true);
    assert.equal(
      isInstagramReelMedia({
        type: 'embed',
        url: 'https://www.instagram.com/reel/Cabc123DEFg/embed/captioned/',
        caption: '@kim',
      }),
      true,
    );
  });

  it('인스타가 아닌 영상과 썸네일은 자체 재생 대상이 아니다', () => {
    assert.equal(isInstagramReelMedia(reelMedia({ url: 'https://cdn.example.com/a.mp4' })), false);
    assert.equal(isInstagramHosted(reelMedia()), true);
    // 썸네일은 인스타 CDN 이어도 '영상 영역' 은 아니다.
    assert.equal(
      isInstagramHosted({ type: 'image', url: 'https://scontent.cdninstagram.com/t51/1.jpg', caption: '' }),
      true,
    );
    assert.equal(
      isInstagramReelMedia({ type: 'image', url: 'https://scontent.cdninstagram.com/t51/1.jpg', caption: '' }),
      false,
    );
    assert.equal(isInstagramReelMedia(undefined), false);
    assert.equal(isInstagramReelMedia({ type: 'video', url: 'not a url', caption: '' }), false);
  });

  it('캡션 앞머리에서 제작자 아이디를 꺼낸다', () => {
    assert.equal(mediaOwnerHandle(reelMedia()), 'kim');
    assert.equal(mediaOwnerHandle({ type: 'video', url: 'https://a.co/v.mp4', caption: '' }), null);
  });

  it('직링크는 캡션의 원본 마커로, 임베드는 임베드 주소로 원본 페이지를 되찾는다', () => {
    assert.equal(reelSourcePageUrl(reelMedia()), 'https://www.instagram.com/reel/Cabc123DEFg/');
    assert.equal(
      reelSourcePageUrl({
        type: 'embed',
        url: 'https://www.instagram.com/reel/Cxyz789GHIl/embed/captioned/',
        caption: '@lee 릴스',
      }),
      'https://www.instagram.com/reel/Cxyz789GHIl/',
    );
    assert.equal(reelSourcePageUrl(reelMedia({ caption: '@kim 릴스 · 재생 1' })), null);
  });

  it('옛 캡션 임베드 주소는 재생 면적만 남긴다', () => {
    assert.equal(
      instagramEmbedWithoutCaption('https://www.instagram.com/reel/Cabc123DEFg/embed/captioned/'),
      'https://www.instagram.com/reel/Cabc123DEFg/embed/',
    );
    assert.equal(
      instagramEmbedWithoutCaption('https://www.youtube.com/embed/abc'),
      'https://www.youtube.com/embed/abc',
    );
  });
});

const REELS_BODY = [
  '- **@kim (재생 1,200)** 신상 디저트 리뷰',
  '- **@lee (재생 900)** 챌린지 댄스',
  '',
  '## 인기 Instagram Reels (밈 · 디저트 · 팝업)',
  '1. **@kim** (재생 1,200 · 좋아요 30) — 신상 디저트 리뷰 [릴스 보기](https://www.instagram.com/reel/Cabc123DEFg/)',
  '2. **@lee** (재생 900 · 좋아요 12) — 챌린지 댄스 [릴스 보기](https://www.instagram.com/reel/Cxyz789GHIl/)',
].join('\n');

const HERO: MediaItem = {
  type: 'image',
  url: 'https://scontent-icx1-1.cdninstagram.com/v/t51/top.jpg',
  caption: '@kim',
};
const KIM_VIDEO = reelMedia();
const LEE_EMBED: MediaItem = {
  type: 'embed',
  url: 'https://www.instagram.com/reel/Cxyz789GHIl/embed/captioned/',
  caption: '@lee 릴스 · 재생 900 · 챌린지 댄스',
};

describe('릴스 피드의 컨텍스트 레이아웃 (영상 영역만)', () => {
  const layout = buildContextualMediaLayout(REELS_BODY, [HERO, KIM_VIDEO, LEE_EMBED]);

  it('영상도 본문 항목과 매칭되고, 어디에도 못 붙은 미디어로 사라지지 않는다', () => {
    assert.deepEqual(layout.nonImageMedia, []);
    assert.deepEqual(layout.unmatchedMedia, []);
    const placed = layout.segments.flatMap((s) => s.images.map((m) => m.url));
    assert.deepEqual(new Set(placed), new Set([HERO.url, KIM_VIDEO.url, LEE_EMBED.url]));
  });

  it('릴스 항목은 자기 번호 항목에 붙고, 직링크 항목은 본문 텍스트를 가린다', () => {
    const kimItem = layout.segments.find((s) => s.markdown.startsWith('1. **@kim**'));
    const leeItem = layout.segments.find((s) => s.markdown.startsWith('2. **@lee**'));
    assert.ok(kimItem && leeItem);
    assert.ok(kimItem!.images.some((m) => m.type === 'video'));
    assert.equal(showsVideoAreaOnly(kimItem!.images), true);
    // 직링크가 없어 임베드로 폴백한 항목은 본문이 유일한 정보 원천이므로 텍스트를 남긴다.
    assert.equal(showsVideoAreaOnly(leeItem!.images), false);
  });

  it('이어 붙은 릴스는 한 갤러리로 묶이고, 영상이 대체한 인스타 썸네일은 빠진다', () => {
    const units = groupContextualUnits(layout.segments);
    const galleries = units.filter((u) => u.kind === 'reel-gallery');
    assert.equal(galleries.length, 1);
    const gallery = galleries[0];
    assert.ok(gallery && gallery.kind === 'reel-gallery');
    assert.deepEqual(gallery.images.map((m) => m.type), ['video']);
    // 임베드 항목은 일반 세그먼트로 남는다.
    assert.ok(
      units.some((u) => u.kind === 'segment' && u.segment.markdown.startsWith('2. **@lee**')),
    );
  });
});
