import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildChallengeSigningMessage,
  suggestDeviceName,
} from '../../src/domain/entities/auth.ts';
import {
  buildVersionProbeUrl,
  canProbeVersion,
  extractEntryAssetHash,
  extractRunningAssetHash,
  formatBuildTime,
  formatVersionLabel,
  getDisplayModeLabel,
  isStaleBuild,
  isStandaloneDisplayMode,
} from '../../src/domain/entities/appInfo.ts';
import {
  buildCardPreview,
  buildHoloboxEmbedExternalHref,
  buildHoloboxEmbedIframeSrc,
  extractBullets,
  extractHoloboxEmbed,
  extractRigViewer,
  extractSourceLinks,
  formatRelativeTime,
  formatSavedDateLabel,
  resolveHoloboxEmbedBaseUrl,
} from '../../src/domain/entities/artifact.ts';
import {
  buildAutoRouteNextStepPayload,
  buildCategoryTabs,
  buildCountLabel,
  buildInstructionInputs,
  buildProjectFilterTabs,
  computeSwipeQueue,
  enrichJobsForList,
  filterAndSortJobs,
  groupJobsByProject,
  hasActiveNextStepRun,
  shouldPollJobDetail,
  statusStatsCount,
  INSTRUCTION_ROUTER_WEBHOOK_URL,
  type Job,
  type JobDetail,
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

  it('computes swipe queue excluding in-flight and skipped items while pruning stale skips', () => {
    const jobs = [makeJob({ id: 'j1' }), makeJob({ id: 'j2' }), makeJob({ id: 'j3' })];
    const result = computeSwipeQueue({
      waitingJobs: jobs,
      skippedIds: ['j1', 'gone-id'],
      inFlightJobIds: ['j2'],
    });

    assert.deepEqual(result.visibleJobs.map((j) => j.id), ['j3']);
    assert.deepEqual(result.validSkippedIds, ['j1']);
  });

  it('hides jobs with in-flight decisions even while the server list still returns them', () => {
    const jobs = [makeJob({ id: 'j1' }), makeJob({ id: 'j2' })];
    const result = computeSwipeQueue({
      waitingJobs: jobs,
      skippedIds: [],
      inFlightJobIds: ['j1'],
    });

    assert.deepEqual(result.visibleJobs.map((j) => j.id), ['j2']);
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

  it('extracts Holobox embed config for Holobox feeds and builds iframe src cleanly', () => {
    const holoboxJob = makeJob({
      source_name: 'Holobox 트렌드 춤·노래 생성기',
      final_artifact: {
        content_type: 'markdown',
        title: '[트렌드 춤·노래] 챌린지 제작안',
        body: '- 테스트',
        media: [],
        metadata: {
          category: '트렌드 춤·노래',
          target_personas: ['vivi', 'ttori', 'bongpro'],
          tags: ['Holobox', '춤노래'],
        },
      },
    });

    const embed = extractHoloboxEmbed(holoboxJob, holoboxJob.final_artifact);
    assert.ok(embed);
    assert.equal(embed.persona, 'vivi');
    assert.deepEqual(embed.personas, ['vivi', 'ttori', 'bongpro']);
    assert.equal(embed.initialAction, 'dance');

    const localBase = resolveHoloboxEmbedBaseUrl({
      viewerHostname: 'localhost',
      viewerProtocol: 'http:',
    });
    assert.equal(localBase, 'http://127.0.0.1:4100/embed');

    const remoteBase = resolveHoloboxEmbedBaseUrl({
      explicitUrl: 'http://127.0.0.1:4100/embed',
      viewerHostname: 'kok.cchsv.me',
      viewerProtocol: 'https:',
    });
    assert.equal(remoteBase, 'https://holobox.cchsv.me/embed');

    const built = buildHoloboxEmbedIframeSrc(embed, remoteBase);
    assert.equal(built.targetOrigin, 'https://holobox.cchsv.me');
    assert.equal(
      built.src,
      'https://holobox.cchsv.me/embed?persona=vivi&theme=vivi&overlay=0&fit=fill&align=auto',
    );
  });

  it('falls back to matching preview persona for new Holobox persona drafts', () => {
    const draft = makeJob({
      source_name: 'Holobox 페르소나 기획기',
      final_artifact: {
        content_type: 'markdown',
        title: '[신규 방송인] 닥터큐 (drq)',
        body: '- 신규 방송인',
        media: [],
        metadata: {
          persona_id: 'drq',
          music_video_preset: 'coin-chart',
          tags: ['Holobox'],
        },
      },
    });

    const embed = extractHoloboxEmbed(draft, draft.final_artifact);
    assert.ok(embed);
    assert.equal(embed.persona, 'bongpro');
    assert.match(embed.previewNote ?? '', /drq/);
  });

  it('returns null Holobox embed for non-Holobox feeds', () => {
    const regularJob = makeJob();
    assert.equal(extractHoloboxEmbed(regularJob, regularJob.final_artifact), null);
  });

  it('extracts custom VRM embed for generated VRM artifacts even when preview images exist', () => {
    const vrmJob = makeJob({
      source_name: 'Holobox 로컬 VRM 생성기 (MLX + MIA + Blender)',
      final_artifact: {
        content_type: 'markdown',
        title: '[VRM 생성 완료] 네비 (navi) 3D 아바타 패키지',
        body: '- VRM 완료',
        media: [
          { type: 'image', url: '/vrm-files/navi-1/textured_preview.png', caption: '프리뷰' },
          { type: 'file', url: '/vrm-files/navi-1/navi.vrm', caption: 'navi.vrm' },
        ],
        metadata: {
          category: 'VRM',
          persona_id: 'navi',
          persona_name: '네비',
          vrm_url: '/vrm-files/navi-1/navi.vrm',
        },
      },
    });

    const embed = extractHoloboxEmbed(vrmJob, vrmJob.final_artifact);
    assert.ok(embed);
    assert.equal(embed.vrmUrl, '/vrm-files/navi-1/navi.vrm');
    assert.equal(embed.customAvatarName, '네비 (navi)');
    assert.equal(embed.initialAction, null);

    const built = buildHoloboxEmbedIframeSrc(embed, 'http://127.0.0.1:4100/embed');
    assert.match(built.src, /deferAvatar=1/);
    assert.doesNotMatch(built.src, /vrm=/);

    const ext = buildHoloboxEmbedExternalHref(
      embed,
      'https://holobox.cchsv.me/embed',
      'https://kok.cchsv.me',
    );
    assert.match(ext, /vrm=https%3A%2F%2Fkok\.cchsv\.me%2Fvrm-files%2Fnavi-1%2Fnavi\.vrm/);
    assert.doesNotMatch(ext, /deferAvatar=1/);

    const illuJob = makeJob({
      source_name: 'Holobox 외형·보이스 생성기 (ComfyUI + TTS)',
      final_artifact: {
        content_type: 'markdown',
        title: '[외형·보이스 시안] 야연 일러스트 5안',
        body: '- 일러스트',
        media: [
          { type: 'image', url: '/vrm-files/yayeon-1/illustration.png', caption: '시안 #1' },
        ],
        metadata: { category: '외형·보이스', persona_id: 'yayeon' },
      },
    });
    assert.equal(extractHoloboxEmbed(illuJob, illuJob.final_artifact), null);
  });

  it('extracts VRMA, camera timeline, stage production spec, and published productionId cleanly', () => {
    const prodJob = makeJob({
      source_name: 'Holobox 영상·카메라·무대 연출 생성기',
      final_artifact: {
        content_type: 'markdown',
        title: '[무대 연출] 네온 쇼케이스',
        body: '- 무대 연출',
        media: [
          { type: 'image', url: '/vrm-files/stage-1/backdrop.png', caption: '백드롭' },
          { type: 'file', url: '/vrm-files/vrma-1/motion.vrma', caption: 'VRMA' },
        ],
        metadata: {
          category: '무대·연출',
          persona_id: 'vivi',
          vrma_url: '/vrm-files/vrma-1/motion.vrma',
          backdrop_url: '/vrm-files/stage-1/backdrop.png',
          camera_timeline: {
            loop: true,
            totalDuration: 12,
            cues: [{ at: 0, duration: 4, preset: 'orbit-right', transition: 'smooth' }],
          },
          stage_spec: {
            baseTheme: 'bongpro',
            particles: 'sparkles',
            stageRing: true,
          },
        },
      },
    });
    const embed = extractHoloboxEmbed(prodJob, prodJob.final_artifact);
    assert.ok(embed);
    assert.equal(embed.vrmaUrl, '/vrm-files/vrma-1/motion.vrma');
    assert.equal(embed.backdropUrl, '/vrm-files/stage-1/backdrop.png');
    assert.equal(embed.cameraTimeline?.cues.length, 1);
    assert.equal(embed.stageProduction?.particles, 'sparkles');
    assert.equal(embed.theme, 'bongpro');

    const publishedJob = makeJob({
      source_name: 'Holobox 운영 배포기',
      final_artifact: {
        content_type: 'markdown',
        title: '[운영 반영 완료] 네온 쇼케이스',
        body: '- 완료',
        media: [],
        metadata: {
          category: '운영반영',
          production_id: 'neon-showcase-1234',
          holobox_embed: { production_id: 'neon-showcase-1234', persona: 'vivi' },
        },
      },
    });
    const pubEmbed = extractHoloboxEmbed(publishedJob, publishedJob.final_artifact);
    assert.ok(pubEmbed);
    const builtPub = buildHoloboxEmbedIframeSrc(pubEmbed, 'http://127.0.0.1:4100/embed');
    assert.match(builtPub.src, /production=neon-showcase-1234/);

    const vrmaWithCamsJob = makeJob({
      source_name: '쇼츠 리깅 VRMA 추출기',
      final_artifact: {
        content_type: 'markdown',
        title: '[VRMA 추출] 상반신 챌린지',
        body: '- VRMA 추출 완료',
        media: [{ type: 'file', url: '/vrm-files/vrma-2/motion.vrma', caption: 'VRMA' }],
        metadata: {
          category: 'VRMA·모션',
          body_framing: 'waist_up',
          default_camera_id: 'fixed-default',
          camera_options: [
            {
              id: 'fixed-default',
              label: '고정 (상반신)',
              mode: 'fixed',
              is_default: true,
              timeline: {
                loop: true,
                totalDuration: 15,
                cues: [{ at: 0, duration: 15, preset: 'front-medium', transition: 'cut', distanceScale: 0.72, heightOffset: 0.2 }],
              },
            },
            {
              id: 'beat-cut',
              label: '비트 컷 전환',
              mode: 'cut',
              is_default: false,
              timeline: {
                loop: true,
                totalDuration: 15,
                cues: [
                  { at: 0, duration: 5, preset: 'front-medium', transition: 'cut' },
                  { at: 5, duration: 5, preset: 'side-left', transition: 'cut' },
                  { at: 10, duration: 5, preset: 'front-close', transition: 'cut' },
                ],
              },
            },
          ],
          holobox_embed: {
            persona: 'vivi',
            theme: 'vivi',
            vrma_url: '/vrm-files/vrma-2/motion.vrma',
            body_framing: 'waist_up',
          },
        },
      },
    });
    const vrmaCamEmbed = extractHoloboxEmbed(vrmaWithCamsJob, vrmaWithCamsJob.final_artifact);
    assert.ok(vrmaCamEmbed);
    assert.equal(vrmaCamEmbed.bodyFraming, 'waist_up');
    assert.equal(vrmaCamEmbed.defaultCameraId, 'fixed-default');
    assert.equal(vrmaCamEmbed.cameraOptions?.length, 2);
    assert.equal(vrmaCamEmbed.cameraTimeline?.cues[0]?.preset, 'front-medium');
  });

  it('builds instruction inputs and auto-route webhook payload cleanly', () => {
    assert.deepEqual(buildInstructionInputs('   '), {});
    assert.deepEqual(buildInstructionInputs('  봉프로 스타일로 춤 만들어줘  ', { persona_id: 'bongpro' }), {
      persona_id: 'bongpro',
      instruction: '봉프로 스타일로 춤 만들어줘',
    });

    const autoPayload = buildAutoRouteNextStepPayload({
      instruction: ' 또리 버전으로 방송 대본 짜줘 ',
      saveBeforeRun: true,
    });
    assert.equal(autoPayload.webhook_url, INSTRUCTION_ROUTER_WEBHOOK_URL);
    assert.equal(autoPayload.save_before_run, true);
    assert.deepEqual(autoPayload.inputs, {
      routing_mode: 'auto',
      instruction: '또리 버전으로 방송 대본 짜줘',
    });
  });

  it('formats app version metadata and classifies PWA display modes cleanly', () => {
    assert.equal(
      formatVersionLabel({ version: '0.1.0', commitSha: '73f26d2', buildTime: '' }),
      'v0.1.0 (73f26d2)',
    );
    assert.equal(
      formatVersionLabel({ version: 'v0.2.0', commitSha: '', buildTime: '' }),
      'v0.2.0',
    );
    assert.equal(isStandaloneDisplayMode('fullscreen'), true);
    assert.equal(isStandaloneDisplayMode('standalone'), true);
    assert.equal(isStandaloneDisplayMode('browser'), false);
    assert.equal(getDisplayModeLabel('fullscreen'), '전체 화면 앱 (PWA)');
    assert.equal(getDisplayModeLabel('browser'), '웹 브라우저');
    assert.match(formatBuildTime('2026-12-28T04:30:00.000Z'), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    assert.equal(formatBuildTime('invalid'), '');
  });

  it('ships a valid standalone PWA manifest matching background theme color and referenced icon files', () => {
    const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');
    const manifestPath = path.join(publicDir, 'manifest.webmanifest');
    assert.equal(existsSync(manifestPath), true);

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
      name: string;
      display: string;
      display_override?: string[];
      background_color: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
    };

    assert.equal(manifest.name, 'KOK');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.display_override, undefined);
    assert.equal(manifest.background_color, '#05060d');
    assert.equal(manifest.theme_color, '#05060d');
    assert.ok(manifest.icons.length >= 4);

    for (const icon of manifest.icons) {
      const iconPath = path.join(publicDir, icon.src.replace(/^\//, ''));
      assert.equal(existsSync(iconPath), true, `Missing manifest icon: ${icon.src}`);
    }
    assert.equal(existsSync(path.join(publicDir, 'icons/apple-touch-icon.png')), true);
    assert.equal(existsSync(path.join(publicDir, 'sw.js')), true);
  });

  it('builds Zero Trust challenge messages and readable device names', () => {
    assert.equal(
      buildChallengeSigningMessage({
        challengeId: 'ch-1',
        nonce: 'abc',
        deviceId: 'dev-1',
      }),
      'kok-zt-v1:ch-1:abc:dev-1',
    );
    assert.equal(
      suggestDeviceName('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/135.0'),
      'Android Chrome',
    );
    assert.equal(
      suggestDeviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 Safari/605.1.15'),
      'Mac Safari',
    );
  });
});

describe('Count labels and filter tab labels', () => {
  it('builds a labeled count and notes the total only when filtered', () => {
    assert.equal(buildCountLabel({ label: '저장됨', shown: 12 }), '저장됨 12건');
    assert.equal(buildCountLabel({ label: '저장됨', shown: 12, total: 12 }), '저장됨 12건');
    assert.equal(
      buildCountLabel({ label: '저장됨', shown: 3, total: 12 }),
      '저장됨 3건 (전체 12건 중)',
    );
    assert.equal(buildCountLabel({ label: '검토 대기', shown: 0, total: 9 }), '검토 대기 0건 (전체 9건 중)');
  });

  it('maps status filters to server stats', () => {
    const stats = { total: 20, queued: 1, running: 2, waiting_review: 9, completed: 5, discarded: 2, failed: 1 };
    assert.equal(statusStatsCount(undefined, 'completed'), undefined);
    assert.equal(statusStatsCount(stats, ''), 20);
    assert.equal(statusStatsCount(stats, 'waiting_review'), 9);
    assert.equal(statusStatsCount(stats, 'completed'), 5);
  });

  it('uses distinct labels for the project and category "all" tabs', () => {
    assert.equal(buildCategoryTabs([])[0]?.label, '모든 유형');
    assert.equal(buildProjectFilterTabs([], [])[0]?.label, '모든 프로젝트');
  });

  it('extracts deduplicated valid http(s) source links from artifact metadata', () => {
    const links = extractSourceLinks({
      content_type: 'markdown',
      title: '엔터·밈 리포트',
      body: '본문',
      media: [],
      metadata: {
        source_links: [
          {
            id: 'V1',
            type: 'YouTube Shorts',
            category: '밈·숏폼',
            title: '요즘 난리난 챌린지',
            source: '밈채널',
            stats: '조회수 45만회',
            content_source: '자막+설명',
            url: 'https://www.youtube.com/shorts/abc12345678',
          },
          {
            id: 'V1-dup',
            type: 'YouTube Shorts',
            title: '중복 링크',
            url: 'https://www.youtube.com/shorts/abc12345678',
          },
          {
            id: 'BAD',
            type: '기사',
            title: '잘못된 프로토콜',
            url: 'javascript:alert(1)',
          },
          {
            id: 'A1',
            type: '기사',
            category: '소비문화·핫플',
            title: '편의점 두바이 초콜릿 후속 신상 품절대란',
            source: '컬처뉴스',
            stats: '-',
            url: 'https://example.com/news/1',
          },
        ],
      },
    });

    assert.equal(links.length, 2);
    assert.deepEqual(links[0], {
      id: 'V1',
      type: 'YouTube Shorts',
      category: '밈·숏폼',
      title: '요즘 난리난 챌린지',
      source: '밈채널',
      stats: '조회수 45만회',
      contentSource: '자막+설명',
      url: 'https://www.youtube.com/shorts/abc12345678',
    });
    assert.deepEqual(links[1], {
      id: 'A1',
      type: '기사',
      category: '소비문화·핫플',
      title: '편의점 두바이 초콜릿 후속 신상 품절대란',
      source: '컬처뉴스',
      stats: undefined,
      contentSource: undefined,
      url: 'https://example.com/news/1',
    });
  });

  it('extracts rig viewer config for synchronized shorts skeleton and face rigging feeds', () => {
    const rigArtifact = {
      content_type: 'markdown' as const,
      title: '[쇼츠 리깅] 댄스 챌린지',
      body: '- 뼈대 96% · 얼굴 92% 추출 완료',
      media: [],
      metadata: {
        category: '리깅·모션',
        rig_viewer: {
          video_url: '/vrm-files/rig-123/source.mp4',
          audio_url: '/vrm-files/rig-123/audio.mp3',
          thumbnail_url: '/vrm-files/rig-123/thumbnail.jpg',
          rig_data_url: '/vrm-files/rig-123/rig_data.json',
          source_url: 'https://www.youtube.com/shorts/abc12345678',
          title: '댄스 챌린지 쇼츠',
          duration_sec: 16.5,
          fps: 24,
          frame_count: 396,
          width: 540,
          height: 960,
          has_body: true,
          has_face: true,
          body_detection_rate: 0.96,
          face_detection_rate: 0.92,
          estimated_bpm: 126,
          rig_mode: 'both',
          top_expressions: [
            { key: 'mouthSmileLeft', label: '미소(좌)', peak: 0.85, avg: 0.41 },
          ],
        },
      },
    };

    const rig = extractRigViewer(rigArtifact);
    assert.ok(rig);
    assert.equal(rig.videoUrl, '/vrm-files/rig-123/source.mp4');
    assert.equal(rig.rigDataUrl, '/vrm-files/rig-123/rig_data.json');
    assert.equal(rig.estimatedBpm, 126);
    assert.equal(rig.defaultRigMode, 'both');
    assert.equal(rig.topExpressions.length, 1);
    assert.equal(rig.topExpressions[0]?.peak, 0.85);

    const preview = buildCardPreview(
      { title: 'fallback', source_name: '쇼츠 리깅', inputs: {} },
      rigArtifact,
    );
    assert.ok(preview.rigViewer);
    assert.equal(preview.thumbnailUrl, '/vrm-files/rig-123/thumbnail.jpg');
    assert.equal(preview.holoboxEmbed, null);

    // Missing required rig_data_url returns null
    assert.equal(
      extractRigViewer({
        ...rigArtifact,
        metadata: { rig_viewer: { video_url: '/vrm-files/rig-123/source.mp4' } },
      }),
      null,
    );
  });
});

describe('Stale build detection (cache-bypassing version probe)', () => {
  const indexHtml = [
    '<!doctype html><html><head></head><body>',
    '<div id="root"></div>',
    '<script type="module" crossorigin src="/assets/index-B_GBfQ6O.js"></script>',
    '<link rel="stylesheet" href="/assets/index-DJyWYvrK.css">',
    '</body></html>',
  ].join('');

  it('extracts entry JS hashes from server html and running scripts', () => {
    assert.equal(extractEntryAssetHash(indexHtml), 'index-B_GBfQ6O.js');
    assert.equal(extractEntryAssetHash('<html></html>'), null);
    assert.equal(
      extractRunningAssetHash([
        'https://kok.cchsv.me/icons/icon.svg',
        'https://kok.cchsv.me/assets/index-B_GBfQ6O.js',
      ]),
      'index-B_GBfQ6O.js',
    );
    assert.equal(extractRunningAssetHash([]), null);
  });

  it('flags stale only when both hashes resolve and differ', () => {
    assert.equal(isStaleBuild({ remoteHash: 'index-NEW.js', currentHash: 'index-OLD.js' }), true);
    assert.equal(isStaleBuild({ remoteHash: 'index-OLD.js', currentHash: 'index-OLD.js' }), false);
    assert.equal(isStaleBuild({ remoteHash: null, currentHash: 'index-OLD.js' }), false);
    assert.equal(isStaleBuild({ remoteHash: 'index-NEW.js', currentHash: null }), false);
  });

  it('probes the html of its own base, not always the site root', () => {
    assert.equal(buildVersionProbeUrl('/'), '/index.html');
    assert.equal(buildVersionProbeUrl('/app/'), '/app/index.html');
    assert.equal(buildVersionProbeUrl('app'), '/app/index.html');
    assert.equal(buildVersionProbeUrl(''), '/index.html');
  });

  it('only treats update detection as available for a running hashed bundle', () => {
    assert.equal(canProbeVersion({ isDev: false, currentHash: 'index-A.js' }), true);
    assert.equal(canProbeVersion({ isDev: false, currentHash: null }), false);
    assert.equal(canProbeVersion({ isDev: true, currentHash: 'index-A.js' }), false);
  });
});

describe('Next-step run state on job detail', () => {
  function makeJobDetail(childJobs: Job[] = [], overrides: Partial<Job> = {}): JobDetail {
    return { ...makeJob(overrides), checkpoints: [], child_jobs: childJobs };
  }

  it('treats queued or running child jobs as an active next-step run', () => {
    assert.equal(
      hasActiveNextStepRun(makeJobDetail([makeJob({ id: 'c1', status: 'running' })])),
      true,
    );
    assert.equal(
      hasActiveNextStepRun(makeJobDetail([makeJob({ id: 'c1', status: 'queued' })])),
      true,
    );
    assert.equal(
      hasActiveNextStepRun(
        makeJobDetail([
          makeJob({ id: 'c1', status: 'completed' }),
          makeJob({ id: 'c2', status: 'discarded' }),
        ]),
      ),
      false,
    );
    assert.equal(hasActiveNextStepRun(makeJobDetail([])), false);
    assert.equal(hasActiveNextStepRun(undefined), false);
  });

  it('keeps detail polling alive while derived jobs run even after the parent completed', () => {
    const parentCompletedChildRunning = makeJobDetail(
      [makeJob({ id: 'c1', status: 'running' })],
      { status: 'completed' },
    );
    assert.equal(shouldPollJobDetail(parentCompletedChildRunning), true);

    const parentSettledChildSettled = makeJobDetail(
      [makeJob({ id: 'c1', status: 'completed' })],
      { status: 'completed' },
    );
    assert.equal(shouldPollJobDetail(parentSettledChildSettled), false);

    const parentWaiting = makeJobDetail([], { status: 'waiting_review' });
    assert.equal(shouldPollJobDetail(parentWaiting), true);
  });
});
