import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApplication, type ApplicationContainer } from '../../src/container.js';
import { FileStarterTemplateSource } from '../../src/infrastructure/filesystem/FileStarterTemplateSource.js';
import { N8nHttpGateway, type FetchFn } from '../../src/infrastructure/n8n/N8nHttpGateway.js';
import {
  InMemoryBlueprintRepository,
  InMemoryCheckpointRepository,
  InMemoryJobRepository,
  InMemoryScheduleRepository,
  InMemorySettingsRepository,
} from '../fakes/inMemoryRepositories.js';

interface RecordedCall {
  method: string;
  url: string;
  body: unknown;
}

class MockN8nServer {
  readonly requests: RecordedCall[] = [];
  failResumeStatus: number | null = null;

  readonly fetchFn: FetchFn = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    let body: unknown = null;
    if (typeof init?.body === 'string' && init.body) {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }

    this.requests.push({ method, url, body });

    const pathname = new URL(url).pathname;

    if (pathname.includes('/webhook-waiting/')) {
      if (this.failResumeStatus) {
        return new Response('Execution expired', { status: this.failResumeStatus });
      }
      return Response.json({ resumed: true }, { status: 200 });
    }

    if (pathname.includes('/webhook/')) {
      return Response.json({ executionId: 'exec-101' }, { status: 200 });
    }

    if (pathname === '/api/v1/workflows' && method === 'GET') {
      return Response.json(
        {
          data: [
            {
              id: 'wf-1',
              name: 'Base Blog Workflow',
              active: true,
              nodes: [
                {
                  type: 'n8n-nodes-base.webhook',
                  parameters: { path: 'base-blog' },
                },
              ],
            },
          ],
        },
        { status: 200 },
      );
    }

    if (pathname === '/api/v1/workflows/wf-1' && method === 'GET') {
      return Response.json(
        {
          id: 'wf-1',
          name: 'Base Blog Workflow',
          nodes: [
            {
              type: 'n8n-nodes-base.webhook',
              parameters: { path: 'cloned-blog' },
            },
          ],
          connections: {},
          settings: { executionOrder: 'v1' },
        },
        { status: 200 },
      );
    }

    if (pathname === '/api/v1/workflows' && method === 'POST') {
      const payload = (body ?? {}) as Record<string, unknown>;
      return Response.json(
        {
          id: `wf-created-${this.requests.length}`,
          name: payload.name ?? 'Created',
          nodes: payload.nodes ?? [],
          active: false,
        },
        { status: 201 },
      );
    }

    if (pathname.endsWith('/activate') && method === 'POST') {
      const id = pathname.split('/')[4] ?? 'wf-1';
      return Response.json(
        { id, name: 'Activated Workflow', active: true, nodes: [] },
        { status: 200 },
      );
    }

    if (pathname.endsWith('/deactivate') && method === 'POST') {
      const id = pathname.split('/')[4] ?? 'wf-1';
      return Response.json(
        { id, name: 'Deactivated Workflow', active: false, nodes: [] },
        { status: 200 },
      );
    }

    if (pathname.startsWith('/api/v1/executions/')) {
      return Response.json({ id: 'exec-101', status: 'error' }, { status: 200 });
    }

    return new Response('Not mocked', { status: 404 });
  };
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoTemplatesDir = path.resolve(currentDir, '../../../n8n/templates');

describe('Kok Studio API Integration (Fastify inject + In-Memory Repositories)', () => {
  let app: ApplicationContainer;
  let mockN8n: MockN8nServer;
  let fakeNow: Date;

  beforeEach(async () => {
    mockN8n = new MockN8nServer();
    fakeNow = new Date('2026-12-15T00:00:00.000Z');
    app = await buildApplication({
      corsOrigins: ['http://localhost:24100'],
      settingsDefaults: {
        n8nBaseUrl: 'http://n8n:5678',
        n8nPublicUrl: 'http://localhost:5678',
        n8nApiKey: 'test-api-key',
        webhookSecret: 'test-secret',
        callbackBaseUrl: 'http://backend:8000',
      },
      blueprintRepo: new InMemoryBlueprintRepository(),
      jobRepo: new InMemoryJobRepository(),
      checkpointRepo: new InMemoryCheckpointRepository(),
      settingsRepo: new InMemorySettingsRepository(),
      scheduleRepo: new InMemoryScheduleRepository(),
      workflowEngine: new N8nHttpGateway(mockN8n.fetchFn),
      templateSource: new FileStarterTemplateSource(repoTemplatesDir),
      clock: { now: () => new Date(fakeNow.getTime()) },
    });
  });

  async function createSampleBlueprint(): Promise<string> {
    const resp = await app.server.inject({
      method: 'POST',
      url: '/api/blueprints',
      payload: {
        name: '블로그 HITL',
        category: 'blog',
        n8n_workflow_id: 'wf-1',
        trigger_webhook_url: '/webhook/content-blog-hitl',
        follow_up_actions: [
          {
            id: 'sns-summary',
            label: 'SNS 요약본 생성',
            webhook_url: '/webhook/content-followup-sns',
          },
        ],
      },
    });
    expect(resp.statusCode).toBe(201);
    return (resp.json() as { id: string }).id;
  }

  it('supports Blueprint CRUD and cloning workflow', async () => {
    const createResp = await app.server.inject({
      method: 'POST',
      url: '/api/blueprints',
      payload: {
        name: '기술 블로그',
        description: 'HITL 초안 생성',
        category: 'blog',
        n8n_workflow_id: 'wf-1',
        n8n_workflow_name: 'Base Blog Workflow',
        trigger_webhook_url: '/webhook/base-blog',
        input_schema: [{ key: 'topic', label: '주제', type: 'text', required: true }],
        follow_up_actions: [
          { id: 'sns', label: 'SNS 요약', webhook_url: '/webhook/content-followup-sns' },
        ],
      },
    });
    expect(createResp.statusCode).toBe(201);
    const bp = createResp.json() as Record<string, unknown>;
    expect(bp.n8n_editor_url).toBe('http://localhost:5678/workflow/wf-1');
    const bpId = String(bp.id);

    const listResp = await app.server.inject({ method: 'GET', url: '/api/blueprints' });
    expect(listResp.statusCode).toBe(200);
    expect((listResp.json() as unknown[]).length).toBe(1);

    const cloneResp = await app.server.inject({
      method: 'POST',
      url: `/api/blueprints/${bpId}/clone-workflow`,
      payload: { new_workflow_name: '기술 블로그 커스텀 v2', activate: false },
    });
    expect(cloneResp.statusCode).toBe(200);
    const clonedBp = cloneResp.json() as Record<string, string>;
    expect(clonedBp.n8n_workflow_name).toBe('기술 블로그 커스텀 v2');
    expect(clonedBp.n8n_workflow_id.startsWith('wf-created-')).toBe(true);
    expect(clonedBp.trigger_webhook_url).toBe('/webhook/cloned-blog');

    const delResp = await app.server.inject({
      method: 'DELETE',
      url: `/api/blueprints/${bpId}`,
    });
    expect(delResp.statusCode).toBe(204);
  });

  it('imports starter templates from filesystem and seeds starter blueprint', async () => {
    const resp = await app.server.inject({
      method: 'POST',
      url: '/api/settings/n8n/import-templates',
    });
    expect(resp.statusCode).toBe(200);
    const data = resp.json() as {
      imported: Array<{ status: string }>;
      seeded_blueprints: number;
    };
    expect(data.imported.length).toBe(2);
    expect(data.imported.every((item) => item.status === 'imported')).toBe(true);
    expect(data.seeded_blueprints).toBe(1);

    const bps = (await app.server.inject({ method: 'GET', url: '/api/blueprints' })).json() as Array<
      Record<string, unknown>
    >;
    expect(bps.length).toBe(1);
    expect(bps[0]?.slug).toBe('starter-blog-hitl');
    expect(bps[0]?.n8n_workflow_id).not.toBeNull();
  });

  it('executes full HITL revise -> approve -> complete -> follow-up flow', async () => {
    const bpId = await createSampleBlueprint();

    // 1. Start job
    const jobResp = await app.server.inject({
      method: 'POST',
      url: '/api/jobs',
      payload: { blueprint_id: bpId, inputs: { topic: 'MongoDB와 n8n 활용법' } },
    });
    expect(jobResp.statusCode).toBe(201);
    const job = jobResp.json() as Record<string, string>;
    const jobId = job.id;
    expect(job.status).toBe('running');
    expect(job.n8n_execution_id).toBe('exec-101');
    expect(mockN8n.requests.at(-1)?.url).toBe('http://n8n:5678/webhook/content-blog-hitl');

    // 2. Unauthorized checkpoint webhook is rejected
    const unauth = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/checkpoint',
      payload: {
        job_id: jobId,
        resume_url: 'http://localhost:5678/webhook-waiting/101',
        artifact: { content_type: 'markdown', title: 'v1', body: '초안 1' },
      },
    });
    expect(unauth.statusCode).toBe(401);

    // 3. Valid checkpoint v1 arrives
    const cp1Resp = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/checkpoint',
      headers: { 'X-Webhook-Secret': 'test-secret' },
      payload: {
        job_id: jobId,
        step_key: 'draft_review',
        step_name: '초안 검토 (v1)',
        resume_url: 'http://localhost:5678/webhook-waiting/101',
        n8n_execution_id: 'exec-101',
        artifact: { content_type: 'markdown', title: 'v1 제목', body: '# 초안 1' },
      },
    });
    expect(cp1Resp.statusCode).toBe(201);
    const cp1 = cp1Resp.json() as { id: string; version: number; status: string };
    expect(cp1.version).toBe(1);
    expect(cp1.status).toBe('pending');

    const detail = (
      await app.server.inject({ method: 'GET', url: `/api/jobs/${jobId}` })
    ).json() as Record<string, unknown>;
    expect(detail.status).toBe('waiting_review');
    expect(detail.current_checkpoint_id).toBe(cp1.id);

    // 4. User requests revision with feedback
    const reviseResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${jobId}/checkpoints/${cp1.id}/decision`,
      payload: { action: 'revise', feedback: '도입부를 더 구체적으로 써주세요' },
    });
    expect(reviseResp.statusCode).toBe(200);
    expect((reviseResp.json() as { status: string }).status).toBe('running');
    expect(mockN8n.requests.at(-1)?.url).toBe('http://n8n:5678/webhook-waiting/101');
    expect((mockN8n.requests.at(-1)?.body as Record<string, unknown>).action).toBe('revise');

    // Double decision returns 409
    const dupResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${jobId}/checkpoints/${cp1.id}/decision`,
      payload: { action: 'approve' },
    });
    expect(dupResp.statusCode).toBe(409);

    // 5. Checkpoint v2 arrives
    const cp2Resp = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/checkpoint',
      headers: { 'X-Webhook-Secret': 'test-secret' },
      payload: {
        job_id: jobId,
        step_key: 'draft_review',
        step_name: '초안 검토 (v2)',
        resume_url: 'http://localhost:5678/webhook-waiting/102',
        artifact: { content_type: 'markdown', title: 'v2 제목', body: '# 보완된 초안 2' },
      },
    });
    expect(cp2Resp.statusCode).toBe(201);
    const cp2 = cp2Resp.json() as { id: string; version: number };
    expect(cp2.version).toBe(2);

    // 6. Edit artifact inline and approve
    const edited = {
      content_type: 'markdown',
      title: '최종 수정 제목',
      body: '# 사용자가 다듬은 최종 본문',
      media: [],
      metadata: { edited_by_user: true },
    };
    const approveResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${jobId}/checkpoints/${cp2.id}/decision`,
      payload: { action: 'approve', feedback: '좋습니다!', edited_artifact: edited },
    });
    expect(approveResp.statusCode).toBe(200);
    expect(mockN8n.requests.at(-1)?.url).toBe('http://n8n:5678/webhook-waiting/102');
    expect(
      ((mockN8n.requests.at(-1)?.body as Record<string, unknown>).edited_artifact as Record<
        string,
        unknown
      >).title,
    ).toBe('최종 수정 제목');

    // 7. Complete webhook
    const compResp = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/complete',
      headers: { 'X-Webhook-Secret': 'test-secret' },
      payload: { job_id: jobId, final_artifact: edited },
    });
    expect(compResp.statusCode).toBe(200);
    expect((compResp.json() as { status: string }).status).toBe('completed');

    // 8. Follow-up workflow creates child job linked to parent
    const fuResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${jobId}/follow-up`,
      payload: { action_id: 'sns-summary', inputs: { platform: 'LinkedIn' } },
    });
    expect(fuResp.statusCode).toBe(201);
    const child = fuResp.json() as Record<string, string>;
    expect(child.parent_job_id).toBe(jobId);
    expect(child.trigger_action_label).toBe('SNS 요약본 생성');
    expect(mockN8n.requests.at(-1)?.url).toBe('http://n8n:5678/webhook/content-followup-sns');

    const parentDetail = (
      await app.server.inject({ method: 'GET', url: `/api/jobs/${jobId}` })
    ).json() as { child_jobs: Array<{ id: string }> };
    expect(parentDetail.child_jobs.length).toBe(1);
    expect(parentDetail.child_jobs[0]?.id).toBe(child.id);

    // 9. Stats reflect both jobs
    const stats = (
      await app.server.inject({ method: 'GET', url: '/api/jobs/stats' })
    ).json() as Record<string, number>;
    expect(stats.total).toBe(2);
    expect(stats.completed).toBe(1);
    expect(stats.running).toBe(1);
  });

  it('allows discard even when n8n Wait node has expired (404)', async () => {
    const bpId = await createSampleBlueprint();
    const jobId = (
      (
        await app.server.inject({
          method: 'POST',
          url: '/api/jobs',
          payload: { blueprint_id: bpId, inputs: { topic: '폐기 테스트' } },
        })
      ).json() as { id: string }
    ).id;

    const cpId = (
      (
        await app.server.inject({
          method: 'POST',
          url: '/api/webhooks/n8n/checkpoint',
          headers: { 'X-Webhook-Secret': 'test-secret' },
          payload: {
            job_id: jobId,
            resume_url: 'http://localhost:5678/webhook-waiting/expired-1',
            artifact: { content_type: 'markdown', title: '초안', body: '내용' },
          },
        })
      ).json() as { id: string }
    ).id;

    mockN8n.failResumeStatus = 404;
    const discardResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${jobId}/checkpoints/${cpId}/decision`,
      payload: { action: 'discard', feedback: '주제 방향 변경' },
    });
    expect(discardResp.statusCode).toBe(200);
    const body = discardResp.json() as {
      status: string;
      checkpoints: Array<{ status: string }>;
    };
    expect(body.status).toBe('discarded');
    expect(body.checkpoints[0]?.status).toBe('discarded');
  });

  it('syncs external n8n error execution status onto running job', async () => {
    const bpId = await createSampleBlueprint();
    const jobId = (
      (
        await app.server.inject({
          method: 'POST',
          url: '/api/jobs',
          payload: { blueprint_id: bpId, inputs: { topic: '동기화 테스트' } },
        })
      ).json() as { id: string }
    ).id;

    const syncResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${jobId}/sync-status`,
    });
    expect(syncResp.statusCode).toBe(200);
    const body = syncResp.json() as { status: string; error_message: string | null };
    expect(body.status).toBe('failed');
    expect(body.error_message).toContain('exec-101');
  });

  it('creates, pauses, resumes, and triggers once & cron schedules', async () => {
    const bpId = await createSampleBlueprint();

    // Past run_at is rejected with 400
    const badOnce = await app.server.inject({
      method: 'POST',
      url: '/api/schedules',
      payload: {
        blueprint_id: bpId,
        schedule_type: 'once',
        run_at: '2026-12-14T23:00:00.000Z',
        inputs: { topic: '과거 예약' },
      },
    });
    expect(badOnce.statusCode).toBe(400);

    // Valid one-time schedule 30 minutes in the future
    const onceResp = await app.server.inject({
      method: 'POST',
      url: '/api/schedules',
      payload: {
        blueprint_id: bpId,
        title: '1회 예약 블로그',
        schedule_type: 'once',
        run_at: '2026-12-15T00:30:00.000Z',
        inputs: { topic: '예약 실행 테스트' },
      },
    });
    expect(onceResp.statusCode).toBe(201);
    const onceSched = onceResp.json() as { id: string; status: string; next_run_at: string };
    expect(onceSched.status).toBe('active');
    expect(onceSched.next_run_at).toBe('2026-12-15T00:30:00.000Z');

    // Valid cron schedule: every day at 10:00 KST (= 01:00 UTC)
    const cronResp = await app.server.inject({
      method: 'POST',
      url: '/api/schedules',
      payload: {
        blueprint_id: bpId,
        title: '매일 오전 10시 블로그',
        schedule_type: 'cron',
        cron_expr: '0 10 * * *',
        timezone: 'Asia/Seoul',
        inputs: { topic: '데일리 기술 요약' },
      },
    });
    expect(cronResp.statusCode).toBe(201);
    const cronSched = cronResp.json() as { id: string; next_run_at: string };
    expect(cronSched.next_run_at).toBe('2026-12-15T01:00:00.000Z');

    // Pause cron schedule -> should NOT fire even when time passes 01:00 UTC
    const pauseResp = await app.server.inject({
      method: 'POST',
      url: `/api/schedules/${cronSched.id}/pause`,
    });
    expect(pauseResp.statusCode).toBe(200);
    expect((pauseResp.json() as { status: string }).status).toBe('paused');

    // Advance time to 01:05 UTC -> only the once schedule should trigger
    fakeNow = new Date('2026-12-15T01:05:00.000Z');
    const dueResult = await app.useCases.runDueSchedules.execute();
    expect(dueResult.triggeredCount).toBe(1);
    expect(mockN8n.requests.at(-1)?.url).toBe('http://n8n:5678/webhook/content-blog-hitl');

    const onceAfter = (
      await app.server.inject({ method: 'GET', url: `/api/schedules/${onceSched.id}` })
    ).json() as { status: string; run_count: number; last_job_id: string | null };
    expect(onceAfter.status).toBe('completed');
    expect(onceAfter.run_count).toBe(1);
    expect(onceAfter.last_job_id).toBe(dueResult.jobIds[0]);

    // Resume cron schedule -> next_run_at jumps to next day 10:00 KST (2026-12-16 01:00 UTC)
    const resumeResp = await app.server.inject({
      method: 'POST',
      url: `/api/schedules/${cronSched.id}/resume`,
    });
    expect(resumeResp.statusCode).toBe(200);
    const resumed = resumeResp.json() as { status: string; next_run_at: string };
    expect(resumed.status).toBe('active');
    expect(resumed.next_run_at).toBe('2026-12-16T01:00:00.000Z');

    // Trigger cron schedule immediately via run-now
    const runNowResp = await app.server.inject({
      method: 'POST',
      url: `/api/schedules/${cronSched.id}/run-now`,
    });
    expect(runNowResp.statusCode).toBe(201);

    // Delete schedule
    const delResp = await app.server.inject({
      method: 'DELETE',
      url: `/api/schedules/${cronSched.id}`,
    });
    expect(delResp.statusCode).toBe(204);
  });

  it('accepts bodyless POST requests even with application/json content-type', async () => {
    const resp = await app.server.inject({
      method: 'POST',
      url: '/api/settings/seed-starter-blueprint',
      headers: { 'content-type': 'application/json' },
    });
    expect(resp.statusCode).toBe(200);
    expect((resp.json() as { seeded_blueprints: number }).seeded_blueprints).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('activates and deactivates n8n workflows through backend API', async () => {
    const activateResp = await app.server.inject({
      method: 'POST',
      url: '/api/settings/n8n/workflows/wf-1/activate',
    });
    expect(activateResp.statusCode).toBe(200);
    expect((activateResp.json() as { active: boolean }).active).toBe(true);
    expect(mockN8n.requests.at(-1)?.url).toBe('http://n8n:5678/api/v1/workflows/wf-1/activate');

    const deactivateResp = await app.server.inject({
      method: 'POST',
      url: '/api/settings/n8n/workflows/wf-1/deactivate',
    });
    expect(deactivateResp.statusCode).toBe(200);
    expect((deactivateResp.json() as { active: boolean }).active).toBe(false);
    expect(mockN8n.requests.at(-1)?.url).toBe('http://n8n:5678/api/v1/workflows/wf-1/deactivate');
  });
});
