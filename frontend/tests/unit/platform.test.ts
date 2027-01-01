import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCardPreview, type ArtifactPayload } from '../../src/domain/entities/artifact.ts';
import { detectPlatforms } from '../../src/domain/entities/platform.ts';

const artifact = (over: Partial<ArtifactPayload> = {}): ArtifactPayload => ({
  content_type: 'markdown',
  title: '제목',
  body: '- 요약',
  media: [],
  metadata: {},
  ...over,
});

describe('피드 플랫폼 판별 (텍스트 태그 대체)', () => {
  it('source_status 중 수집 성공한 플랫폼만 아이콘 후보로 삼는다', () => {
    assert.deepEqual(
      detectPlatforms({
        metadata: {
          source_status: {
            google: 'ok',
            youtube: 'live',
            tiktok: 'skipped_by_option',
            reels: 'needs_credential',
          },
        },
      }),
      ['youtube', 'google'],
    );
  });

  it('원본 링크 URL 에서 플랫폼을 찾아 고정 순서로 정리한다', () => {
    assert.deepEqual(
      detectPlatforms({
        metadata: {
          source_links: [
            { url: 'https://www.tiktok.com/@a/video/1' },
            { url: 'https://www.youtube.com/shorts/abcdefghijk' },
            { url: 'https://trends.google.com/trending' },
          ],
        },
      }),
      ['youtube', 'tiktok', 'google'],
    );
  });

  it('카테고리·태그·소스명 키워드에서도 플랫폼을 알아낸다', () => {
    assert.deepEqual(
      detectPlatforms({
        sourceName: '엔터·소비·밈 심층분석',
        category: '밈·쇼츠',
        tags: ['#릴스챌린지', '#아이돌댄스'],
      }),
      ['youtube', 'instagram'],
    );
  });

  it('신호가 없으면 빈 목록을 돌려준다', () => {
    assert.deepEqual(detectPlatforms({ category: '심층분석', tags: [] }), []);
  });

  it('카드 미리보기에 플랫폼 아이콘 목록이 담긴다', () => {
    const preview = buildCardPreview(
      { title: '주간 트렌드', source_name: '엔터·소비·밈 심층분석', inputs: {} },
      artifact({
        metadata: {
          category: '심층분석',
          tags: ['쇼츠요약'],
          source_status: { google: 'ok', youtube: 'ok', tiktok: 'missing', reels: 'missing' },
        },
      }),
    );
    assert.deepEqual(preview.platforms, ['youtube', 'google']);
  });
});
