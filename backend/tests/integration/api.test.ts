import { beforeEach, describe, expect, it } from 'vitest';
import { buildApplication, type ApplicationContainer } from '../../src/container.js';
import { N8nHttpGateway, type FetchFn } from '../../src/infrastructure/n8n/N8nHttpGateway.js';
import {
  InMemoryCheckpointRepository,
  InMemoryJobRepository,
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
      return Response.json({ executionId: `exec-${this.requests.length}` }, { status: 200 });
    }

    if (pathname === '/api/v1/workflows' && method === 'GET') {
      return Response.json(
        {
          data: [
            { id: 'wf-1', name: 'Daily News Feed', active: true },
            { id: 'wf-2', name: 'Blog Publisher', active: true },
          ],
        },
        { status: 200 },
      );
    }

    if (pathname.startsWith('/api/v1/executions/')) {
      return Response.json({ id: 'exec-101', status: 'error' }, { status: 200 });
    }

    return new Response('Not mocked', { status: 404 });
  };
}

describe('Kok Studio API Integration (Feed Decisions & n8n Integration)', () => {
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
      jobRepo: new InMemoryJobRepository(),
      checkpointRepo: new InMemoryCheckpointRepository(),
      settingsRepo: new InMemorySettingsRepository(),
      workflowEngine: new N8nHttpGateway(mockN8n.fetchFn),
      clock: { now: () => new Date(fakeNow.getTime()) },
    });
  });

  it('tests n8n connection and updates integration settings', async () => {
    const updateResp = await app.server.inject({
      method: 'PUT',
      url: '/api/settings',
      payload: {
        n8n_public_url: 'https://n8n.example.com',
        n8n_api_key: 'updated-key',
      },
    });
    expect(updateResp.statusCode).toBe(200);
    expect((updateResp.json() as { n8n_public_url: string }).n8n_public_url).toBe(
      'https://n8n.example.com',
    );

    const testResp = await app.server.inject({
      method: 'POST',
      url: '/api/settings/test-n8n',
      headers: { 'content-type': 'application/json' },
    });
    expect(testResp.statusCode).toBe(200);
    const body = testResp.json() as { ok: boolean; workflow_count: number };
    expect(body.ok).toBe(true);
    expect(body.workflow_count).toBe(2);
  });

  it('ingests standalone feed from n8n, saves it, and runs selected next steps', async () => {
    // 1. Unauthorized webhook is rejected
    const unauth = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/feed',
      payload: {
        artifact: { content_type: 'markdown', title: '초안', body: '내용' },
      },
    });
    expect(unauth.statusCode).toBe(401);

    // 2. Feed arrives from n8n with multiple next_steps (no pre-created job or resume_url required)
    const feedResp = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/feed',
      headers: { 'X-Webhook-Secret': 'test-secret' },
      payload: {
        source_name: '테크 뉴스',
        n8n_workflow_id: 'wf-1',
        n8n_execution_id: 'exec-101',
        artifact: {
          content_type: 'markdown',
          title: 'AI 에이전트 주간 브리핑',
          body: '- 핵심 포인트 1\n- 핵심 포인트 2',
        },
        next_steps: [
          {
            id: 'publish-blog',
            label: '블로그 발행',
            description: '블로그 초안으로 변환 후 발행',
            webhook_url: '/webhook/publish-blog',
          },
          {
            id: 'make-sns',
            label: 'SNS 쓰레드 생성',
            description: '짧은 쓰레드 포맷 변환',
            webhook_url: '/webhook/make-sns',
          },
          {
            id: 'send-newsletter',
            label: '뉴스레터 발송',
            description: '구독자에게 발송',
            webhook_url: '/webhook/send-newsletter',
          },
        ],
      },
    });
    expect(feedResp.statusCode).toBe(201);
    const cp = feedResp.json() as { id: string; job_id: string; status: string };
    expect(cp.status).toBe('pending');

    // 3. Verify waiting job detail has next_steps and n8n execution link
    const detail = (
      await app.server.inject({ method: 'GET', url: `/api/jobs/${cp.job_id}` })
    ).json() as {
      status: string;
      source_name: string;
      n8n_execution_url: string;
      next_steps: Array<{ id: string }>;
    };
    expect(detail.status).toBe('waiting_review');
    expect(detail.source_name).toBe('테크 뉴스');
    expect(detail.n8n_execution_url).toBe('http://localhost:5678/workflow/wf-1/executions/exec-101');
    expect(detail.next_steps.map((s) => s.id)).toEqual([
      'publish-blog',
      'make-sns',
      'send-newsletter',
    ]);

    // 4. Select 2 of the 3 next steps to run directly from the waiting feed item
    const nextResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${cp.job_id}/next-steps`,
      payload: {
        action_ids: ['publish-blog', 'make-sns'],
        save_before_run: true,
      },
    });
    expect(nextResp.statusCode).toBe(201);
    const nextData = nextResp.json() as {
      parent: { status: string; child_jobs: Array<{ id: string }> };
      child_jobs: Array<{ id: string; parent_job_id: string; trigger_action_label: string }>;
    };
    expect(nextData.parent.status).toBe('completed');
    expect(nextData.child_jobs.length).toBe(2);
    expect(nextData.child_jobs.map((j) => j.trigger_action_label)).toEqual([
      '블로그 발행',
      'SNS 쓰레드 생성',
    ]);
    expect(mockN8n.requests.map((r) => r.url)).toEqual([
      'http://n8n:5678/webhook/publish-blog',
      'http://n8n:5678/webhook/make-sns',
    ]);

    // 5. Saved item can later be discarded
    const discardResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${cp.job_id}/discard`,
    });
    expect(discardResp.statusCode).toBe(200);
    expect((discardResp.json() as { status: string }).status).toBe('discarded');
  });

  it('supports Wait-node checkpoint resume and tolerates expired Wait node on discard', async () => {
    const cpResp = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/checkpoint',
      headers: { 'X-Webhook-Secret': 'test-secret' },
      payload: {
        resume_url: 'http://localhost:5678/webhook-waiting/expired-1',
        n8n_execution_id: 'exec-101',
        artifact: { content_type: 'markdown', title: '초안', body: '내용' },
      },
    });
    expect(cpResp.statusCode).toBe(201);
    const cp = cpResp.json() as { id: string; job_id: string };

    // Double decision on approve/discard returns 409 after discard
    mockN8n.failResumeStatus = 404;
    const discardResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${cp.job_id}/checkpoints/${cp.id}/decision`,
      payload: { action: 'discard', feedback: '주제 방향 변경' },
    });
    expect(discardResp.statusCode).toBe(200);
    expect((discardResp.json() as { status: string }).status).toBe('discarded');

    const dupResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${cp.job_id}/checkpoints/${cp.id}/decision`,
      payload: { action: 'approve' },
    });
    expect(dupResp.statusCode).toBe(409);
  });

  it('syncs external n8n error execution status onto running child job', async () => {
    const feedResp = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/complete',
      headers: { 'X-Webhook-Secret': 'test-secret' },
      payload: {
        source_name: '요약 봇',
        final_artifact: { content_type: 'markdown', title: '완료본', body: '내용' },
        next_steps: [
          {
            id: 'publish',
            label: '발행',
            webhook_url: '/webhook/publish',
          },
        ],
      },
    });
    expect(feedResp.statusCode).toBe(200);
    const parent = feedResp.json() as { id: string };

    const fuResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${parent.id}/next-steps`,
      payload: { action_ids: ['publish'] },
    });
    expect(fuResp.statusCode).toBe(201);
    const childId = (fuResp.json() as { child_jobs: Array<{ id: string }> }).child_jobs[0]!.id;

    const syncResp = await app.server.inject({
      method: 'POST',
      url: `/api/jobs/${childId}/sync-status`,
    });
    expect(syncResp.statusCode).toBe(200);
    const body = syncResp.json() as { status: string; error_message: string | null };
    expect(body.status).toBe('failed');
    expect(body.error_message).toContain('exec-1');
  });
});
