import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCardPreview,
  extractBullets,
  formatRelativeTime,
  formatSavedDateLabel,
} from '../../src/domain/entities/artifact.ts';
import {
  buildCategoryTabs,
  buildProjectFilterTabs,
  computeSwipeQueue,
  enrichJobsForList,
  filterAndSortJobs,
  groupJobsByProject,
  type Job,
} from '../../src/domain/entities/job.ts';
import {
  ALL_PROJECTS_KEY,
  UNASSIGNED_PROJECT_KEY,
  type Project,
} from '../../src/domain/entities/project.ts';
import { resolveExternalBrowserUrl } from '../../src/domain/entities/settings.ts';

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 'job-1',
    source_name: '테크 뉴스',
    title: 'AI 에이전트 시장 급성장',
    status: 'completed',
    inputs: { tags: ['AI에이전트', '자동화'] },
    next_steps: [],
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
        source_name: '경제',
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

  it('builds project filter tabs, groups jobs by project with unassigned bucket, and filters by project', () => {
    const projects: Project[] = [
      {
        id: 'proj-1',
        name: 'AI 뉴스레터',
        description: '주간 리포트',
        color: 'indigo',
        created_at: '2026-12-18T00:00:00.000Z',
        updated_at: '2026-12-18T00:00:00.000Z',
      },
      {
        id: 'proj-2',
        name: '쇼츠 제작',
        description: '',
        color: 'rose',
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T00:00:00.000Z',
      },
    ];

    const items = enrichJobsForList([
      makeJob({ id: 'j1', project_id: 'proj-1', updated_at: '2026-12-18T10:00:00.000Z' }),
      makeJob({ id: 'j2', project_id: null, updated_at: '2026-12-18T09:00:00.000Z' }),
      makeJob({ id: 'j3', project_id: 'proj-1', updated_at: '2026-12-18T08:00:00.000Z' }),
    ]);

    const tabs = buildProjectFilterTabs(items, projects);
    assert.deepEqual(
      tabs.map((t) => [t.key, t.count]),
      [
        [ALL_PROJECTS_KEY, 3],
        ['proj-1', 2],
        ['proj-2', 0],
        [UNASSIGNED_PROJECT_KEY, 1],
      ],
    );

    const groups = groupJobsByProject(items, projects);
    assert.deepEqual(
      groups.map((g) => [g.key, g.label, g.items.map((x) => x.job.id)]),
      [
        ['proj-1', 'AI 뉴스레터', ['j1', 'j3']],
        [UNASSIGNED_PROJECT_KEY, '미분류', ['j2']],
      ],
    );

    const unassignedOnly = filterAndSortJobs({
      items,
      category: 'ALL',
      projectFilter: UNASSIGNED_PROJECT_KEY,
      projects,
      searchQuery: '',
      sortOrder: 'desc',
    });
    assert.deepEqual(unassignedOnly.map((x) => x.job.id), ['j2']);

    const byProjectNameSearch = filterAndSortJobs({
      items,
      category: 'ALL',
      projectFilter: ALL_PROJECTS_KEY,
      projects,
      searchQuery: '뉴스레터',
      sortOrder: 'desc',
    });
    assert.deepEqual(byProjectNameSearch.map((x) => x.job.id), ['j1', 'j3']);
  });

  it('rewrites localhost URLs to viewer hostname only when accessed remotely', () => {
    assert.equal(
      resolveExternalBrowserUrl('http://localhost:5678/workflow/1', '192.168.0.10'),
      'http://192.168.0.10:5678/workflow/1',
    );
    assert.equal(
      resolveExternalBrowserUrl('http://localhost:5678/workflow/1', 'localhost'),
      'http://localhost:5678/workflow/1',
    );
  });
});
