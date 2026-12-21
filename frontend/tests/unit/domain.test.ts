import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCardPreview,
  extractBullets,
  formatRelativeTime,
  formatSavedDateLabel,
} from '../../src/domain/entities/artifact.ts';
import {
  buildInitialInputsFromSchema,
  normalizeBlueprintInput,
} from '../../src/domain/entities/blueprint.ts';
import {
  buildCategoryTabs,
  computeSwipeQueue,
  enrichJobsForList,
  filterAndSortJobs,
  type Job,
} from '../../src/domain/entities/job.ts';
import {
  buildCronScheduleInput,
  buildOnceScheduleInput,
} from '../../src/domain/entities/schedule.ts';
import { resolveExternalBrowserUrl } from '../../src/domain/entities/settings.ts';

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 'job-1',
    blueprint_id: 'bp-1',
    blueprint_name: '테크 뉴스',
    title: 'AI 에이전트 시장 급성장',
    status: 'completed',
    inputs: { tags: ['AI에이전트', '자동화'] },
    final_artifact: {
      content_type: 'markdown',
      title: '글로벌 AI 에이전트 시장 폭발',
      body: '- 멀티태스킹 워크플로 자동화\n- **글로벌 기업** 도입 본격화',
      media: [{ type: 'image', url: 'https://example.com/hero.png', caption: 'hero' }],
      metadata: { category: '테크 · AI' },
    },
    created_at: '2026-12-18T08:00:00.000Z',
    updated_at: '2026-12-18T09:00:00.000Z',
    ...overrides,
  };
}

describe('Domain Entities & Business Rules', () => {
  it('extracts clean markdown bullets and builds card preview', () => {
    const job = makeJob();
    const preview = buildCardPreview(job, job.final_artifact, 4);

    assert.equal(preview.category, '테크 · AI');
    assert.equal(preview.title, '글로벌 AI 에이전트 시장 폭발');
    assert.equal(preview.thumbnailUrl, 'https://example.com/hero.png');
    assert.deepEqual(preview.bullets, ['멀티태스킹 워크플로 자동화', '글로벌 기업 도입 본격화']);
    assert.deepEqual(preview.tags, ['#AI에이전트', '#자동화']);
  });

  it('falls back to sentence splitting when no bullet list exists', () => {
    const bullets = extractBullets('첫 번째 핵심 요약입니다. 두 번째 문장입니다! 세 번째 문장입니다.', 2);
    assert.deepEqual(bullets, ['첫 번째 핵심 요약입니다.', '두 번째 문장입니다!']);
  });

  it('formats relative times and saved date labels deterministically with injected clock', () => {
    const now = new Date('2026-12-18T10:00:00.000Z');
    assert.equal(formatRelativeTime('2026-12-18T09:45:00.000Z', now), '15분 전');
    assert.equal(formatRelativeTime('2026-12-18T07:00:00.000Z', now), '3시간 전');
    assert.equal(formatSavedDateLabel('2026-12-18T02:00:00.000Z', now), '오늘 저장');
    assert.equal(formatSavedDateLabel('2026-12-17T02:00:00.000Z', now), '어제 저장');
    assert.equal(formatSavedDateLabel('2026-12-15T02:00:00.000Z', now), '3일 전 저장');
  });

  it('computes swipe queue excluding dismissed and skipped items while pruning stale skips', () => {
    const jobs = [makeJob({ id: 'j1' }), makeJob({ id: 'j2' }), makeJob({ id: 'j3' })];
    const result = computeSwipeQueue({
      waitingJobs: jobs,
      skippedIds: ['j1', 'gone-id'],
      dismissedIds: ['j2'],
    });

    assert.deepEqual(result.visibleJobs.map((j) => j.id), ['j3']);
    assert.deepEqual(result.validSkippedIds, ['j1']);
  });

  it('builds category tabs and filters/sorts saved jobs', () => {
    const items = enrichJobsForList([
      makeJob({ id: 'a', updated_at: '2026-12-17T09:00:00.000Z' }),
      makeJob({
        id: 'b',
        blueprint_name: '경제',
        title: '금리 동결 여파',
        final_artifact: {
          content_type: 'markdown',
          title: '금리 동결 여파',
          body: '- 글로벌 기술주 반등',
          media: [],
          metadata: { category: '경제' },
        },
        updated_at: '2026-12-18T09:00:00.000Z',
      }),
    ]);

    const tabs = buildCategoryTabs(items);
    assert.equal(tabs[0]?.key, 'ALL');
    assert.equal(tabs[0]?.count, 2);

    const filtered = filterAndSortJobs({
      items,
      category: '경제',
      searchQuery: '기술주',
      sortOrder: 'desc',
    });
    assert.deepEqual(filtered.map((x) => x.job.id), ['b']);
  });

  it('normalizes blueprint drafts and builds schema defaults', () => {
    const normalized = normalizeBlueprintInput({
      name: '  블로그 생성  ',
      category: '  ',
      description: ' 설명 ',
      n8n_workflow_id: '  ',
      n8n_workflow_name: null,
      trigger_webhook_url: ' /webhook/test ',
      input_schema: [
        { key: 'topic', label: '주제', type: 'text', required: true, placeholder: '', default_value: 'AI', options: [] },
        { key: '   ', label: '빈필드', type: 'text', required: false, placeholder: '', options: [] },
      ],
      follow_up_actions: [
        { id: 'f1', label: 'SNS', description: '', webhook_url: '/webhook/sns' },
        { id: 'f2', label: '빈액션', description: '', webhook_url: '  ' },
      ],
    });

    assert.equal(normalized.name, '블로그 생성');
    assert.equal(normalized.category, 'general');
    assert.equal(normalized.n8n_workflow_id, null);
    assert.equal(normalized.input_schema.length, 1);
    assert.equal(normalized.follow_up_actions.length, 1);
    assert.deepEqual(buildInitialInputsFromSchema(normalized.input_schema), { topic: 'AI' });
  });

  it('validates schedule creation inputs', () => {
    assert.throws(() =>
      buildOnceScheduleInput({
        blueprintId: 'bp-1',
        title: '',
        inputs: {},
        runAtLocal: 'invalid-date',
        timezone: 'Asia/Seoul',
      }),
    );

    const cron = buildCronScheduleInput({
      blueprintId: 'bp-1',
      title: '  아침 뉴스  ',
      inputs: { topic: 'tech' },
      cronExpr: ' 0 9 * * * ',
      timezone: 'Asia/Seoul',
    });
    assert.equal(cron.cron_expr, '0 9 * * *');
    assert.equal(cron.title, '아침 뉴스');
  });

  it('rewrites localhost URLs to viewer hostname only when accessed remotely', () => {
    assert.equal(
      resolveExternalBrowserUrl('http://localhost:24300/workflow/1', '192.168.0.10'),
      'http://192.168.0.10:24300/workflow/1',
    );
    assert.equal(
      resolveExternalBrowserUrl('http://localhost:24300/workflow/1', 'localhost'),
      'http://localhost:24300/workflow/1',
    );
  });
});
