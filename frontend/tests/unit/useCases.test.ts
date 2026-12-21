import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ToastStore } from '../../src/adapters/notifications/toastStore.ts';
import type {
  BlueprintGateway,
  JobGateway,
  ScheduleGateway,
  SettingsGateway,
} from '../../src/application/ports/gateways.ts';
import {
  notifyApplicationError,
  shouldRetryQueryError,
} from '../../src/application/useCases/errorHandling.ts';
import { buildFrontendContainer } from '../../src/container.ts';
import { AppError } from '../../src/domain/errors.ts';
import type { JobDetail } from '../../src/domain/entities/job.ts';

describe('Application Use Cases (Framework- & Network-Free)', () => {
  const fixedClock = { now: () => new Date('2026-12-18T10:00:00.000Z') };
  const remoteHost = { getCurrentHostname: () => '10.0.0.5' };

  function createTestContainer() {
    const calls: string[] = [];
    const notifier = new ToastStore(fixedClock);

    const fakeJobDetail: JobDetail = {
      id: 'job-1',
      blueprint_id: 'bp-1',
      blueprint_name: '뉴스 요약',
      title: '테스트 카드',
      status: 'completed',
      inputs: {},
      created_at: '2026-12-18T09:00:00.000Z',
      updated_at: '2026-12-18T09:30:00.000Z',
      checkpoints: [],
      child_jobs: [],
      follow_up_actions: [],
    };

    const jobGateway: JobGateway = {
      getJobStats: async () => ({
        total: 1,
        queued: 0,
        running: 0,
        waiting_review: 1,
        completed: 0,
        discarded: 0,
        failed: 0,
      }),
      listJobs: async () => [fakeJobDetail],
      createJob: async (input) => {
        calls.push(`createJob:${input.blueprint_id}:${input.title ?? ''}`);
        return fakeJobDetail;
      },
      getJobDetail: async () => fakeJobDetail,
      submitDecision: async (jobId, cpId, decision) => {
        calls.push(`decision:${jobId}:${cpId}:${decision.action}`);
        return fakeJobDetail;
      },
      triggerFollowUp: async () => fakeJobDetail,
      syncJobStatus: async () => fakeJobDetail,
    };

    const blueprintGateway: BlueprintGateway = {
      listBlueprints: async () => [],
      createBlueprint: async (data) => {
        calls.push(`createBlueprint:${data.name}:${data.category}`);
        return {
          ...data,
          id: 'bp-new',
          slug: 'bp-new',
          created_at: '2026-12-18T09:00:00.000Z',
          updated_at: '2026-12-18T09:00:00.000Z',
        };
      },
      updateBlueprint: async (id, data) => {
        calls.push(`updateBlueprint:${id}:${data.name}`);
        return {
          id,
          slug: id,
          name: data.name ?? '',
          description: data.description ?? '',
          category: data.category ?? 'general',
          trigger_webhook_url: data.trigger_webhook_url ?? '',
          input_schema: data.input_schema ?? [],
          follow_up_actions: data.follow_up_actions ?? [],
          created_at: '2026-12-18T09:00:00.000Z',
          updated_at: '2026-12-18T09:00:00.000Z',
        };
      },
      deleteBlueprint: async () => undefined,
      cloneBlueprintWorkflow: async () => {
        throw new Error('not used');
      },
      seedStarterBlueprint: async () => ({ seeded_blueprints: 1 }),
    };

    const scheduleGateway: ScheduleGateway = {
      listSchedules: async () => [],
      createSchedule: async (data) => {
        calls.push(`createSchedule:${data.schedule_type}:${data.cron_expr ?? data.run_at}`);
        return {
          id: 'sch-1',
          blueprint_id: data.blueprint_id,
          blueprint_name: '뉴스 요약',
          title: data.title ?? null,
          inputs: data.inputs,
          schedule_type: data.schedule_type,
          run_at: data.run_at ?? null,
          cron_expr: data.cron_expr ?? null,
          timezone: data.timezone ?? 'Asia/Seoul',
          status: 'active',
          run_count: 0,
          created_at: '2026-12-18T09:00:00.000Z',
          updated_at: '2026-12-18T09:00:00.000Z',
        };
      },
      pauseSchedule: async () => {
        throw new Error('not used');
      },
      resumeSchedule: async () => {
        throw new Error('not used');
      },
      deleteSchedule: async () => undefined,
      runScheduleNow: async () => fakeJobDetail,
    };

    const settingsGateway: SettingsGateway = {
      getSettings: async () => ({
        n8n_base_url: 'http://n8n:5678',
        n8n_public_url: 'http://localhost:24300',
        n8n_api_key: 'key',
        webhook_secret: '',
        callback_base_url: 'http://backend:8000',
      }),
      updateSettings: async (data) => ({
        n8n_base_url: 'http://n8n:5678',
        n8n_public_url: data.n8n_public_url ?? '',
        n8n_api_key: data.n8n_api_key ?? '',
        webhook_secret: '',
        callback_base_url: 'http://backend:8000',
      }),
      testN8n: async () => ({ ok: true, message: '연결 성공', workflow_count: 3 }),
      listN8nWorkflows: async () => [],
      activateN8nWorkflow: async (id) => ({
        id,
        name: 'Blog HITL',
        active: true,
        webhook_paths: [],
        editor_url: 'http://localhost:24300/workflow/1',
      }),
      deactivateN8nWorkflow: async (id) => ({
        id,
        name: 'Blog HITL',
        active: false,
        webhook_paths: [],
        editor_url: 'http://localhost:24300/workflow/1',
      }),
      importStarterTemplates: async () => ({ imported: [], seeded_blueprints: 1 }),
    };

    const container = buildFrontendContainer({
      jobGateway,
      blueprintGateway,
      scheduleGateway,
      settingsGateway,
      notifier,
      clock: fixedClock,
      hostEnv: remoteHost,
    });

    return { container, calls, notifier };
  }

  it('submits swipe decision and emits success/info notifications via NotifierPort', async () => {
    const { container, calls, notifier } = createTestContainer();
    const received: string[] = [];
    const unsubscribe = notifier.subscribe((items) => {
      if (items[0]) received.push(`${items[0].variant}:${items[0].message}`);
    });

    await container.useCases.jobs.submitSwipeDecision({
      jobId: 'job-1',
      checkpointId: 'cp-1',
      action: 'approve',
    });
    await container.useCases.jobs.submitSwipeDecision({
      jobId: 'job-1',
      checkpointId: 'cp-2',
      action: 'discard',
    });

    unsubscribe();
    notifier.clear();
    for (const id of ['approve', 'discard']) {
      assert.ok(calls.some((c) => c.endsWith(id)));
    }
    assert.ok(received.includes('success:저장됨 목록에 반영되었습니다.'));
    assert.ok(received.includes('info:컨텐츠를 버렸습니다.'));
  });

  it('resolves external URLs through HostEnvironment port and handles errors via AppError', () => {
    const { container, notifier } = createTestContainer();
    assert.equal(
      container.useCases.settings.resolveExternalUrl('http://localhost:24300/workflow/7'),
      'http://10.0.0.5:24300/workflow/7',
    );

    const err404 = new AppError(404, '찾을 수 없음', '/api/jobs/x');
    assert.equal(shouldRetryQueryError(0, err404), false);
    assert.equal(shouldRetryQueryError(0, new AppError(500, '서버 오류', '/api/jobs')), true);

    let lastTitle: string | undefined;
    const unsub = notifier.subscribe((items) => {
      lastTitle = items[0]?.title;
    });
    notifyApplicationError(new AppError(0, '오프라인', '/api/jobs'), notifier);
    unsub();
    notifier.clear();
    assert.equal(lastTitle, '네트워크 오류');
  });

  it('normalizes blueprint input when saving through BlueprintUseCases', async () => {
    const { container, calls } = createTestContainer();
    await container.useCases.blueprints.save(null, {
      name: '  데일리 요약  ',
      category: ' ',
      description: '설명',
      trigger_webhook_url: '/webhook/daily',
      input_schema: [],
      follow_up_actions: [],
    });

    assert.deepEqual(calls, ['createBlueprint:데일리 요약:general']);
  });
});
