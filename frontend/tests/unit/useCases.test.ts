import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ToastStore } from '../../src/adapters/notifications/toastStore.ts';
import type {
  JobGateway,
  ProjectGateway,
  SettingsGateway,
} from '../../src/application/ports/gateways.ts';
import {
  notifyApplicationError,
  shouldRetryQueryError,
} from '../../src/application/useCases/errorHandling.ts';
import { buildFrontendContainer } from '../../src/container.ts';
import { AppError } from '../../src/domain/errors.ts';
import type { JobDetail } from '../../src/domain/entities/job.ts';
import type { Project } from '../../src/domain/entities/project.ts';

describe('Application Use Cases (Framework- & Network-Free)', () => {
  const fixedClock = { now: () => new Date('2026-12-18T10:00:00.000Z') };
  const remoteHost = { getCurrentHostname: () => '10.0.0.5' };

  function createTestContainer() {
    const calls: string[] = [];
    const notifier = new ToastStore(fixedClock);

    const fakeJobDetail: JobDetail = {
      id: 'job-1',
      source_name: '뉴스 요약',
      title: '테스트 카드',
      status: 'completed',
      inputs: {},
      next_steps: [
        { id: 'step-a', label: '블로그 발행', description: '', webhook_url: '/webhook/blog' },
        { id: 'step-b', label: 'SNS 요약', description: '', webhook_url: '/webhook/sns' },
      ],
      created_at: '2026-12-18T09:00:00.000Z',
      updated_at: '2026-12-18T09:30:00.000Z',
      checkpoints: [],
      child_jobs: [],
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
      getJobDetail: async () => fakeJobDetail,
      submitDecision: async (jobId, cpId, decision) => {
        calls.push(`decision:${jobId}:${cpId}:${decision.action}`);
        return fakeJobDetail;
      },
      discardJob: async (jobId) => {
        calls.push(`discard:${jobId}`);
        return { ...fakeJobDetail, status: 'discarded' };
      },
      triggerNextSteps: async (jobId, payload) => {
        const ids = payload.action_ids ?? (payload.action_id ? [payload.action_id] : []);
        calls.push(`nextSteps:${jobId}:${ids.join(',')}`);
        return {
          parent: fakeJobDetail,
          child_jobs: ids.map((id) => ({
            ...fakeJobDetail,
            id: `child-${id}`,
            parent_job_id: jobId,
            trigger_action_label: id === 'step-a' ? '블로그 발행' : 'SNS 요약',
          })),
        };
      },
      assignJobProject: async (jobId, projectId) => {
        calls.push(`assignProject:${jobId}:${projectId ?? 'null'}`);
        return { ...fakeJobDetail, project_id: projectId };
      },
      bulkAssignProject: async (jobIds, projectId) => {
        calls.push(`bulkAssign:${jobIds.join(',')}:${projectId ?? 'null'}`);
        return { updated_count: jobIds.length, project_id: projectId };
      },
      syncJobStatus: async () => fakeJobDetail,
      getJobWorkflowProgress: async (jobId) => {
        calls.push(`workflowProgress:${jobId}`);
        return {
          available: true,
          availability: 'live',
          reason: null,
          workflow_id: 'wf-1',
          workflow_name: '테스트 워크플로',
          execution_id: 'exec-1',
          execution_status: 'running',
          execution_url: null,
          workflow_url: null,
          started_at: '2026-12-18T09:00:00.000Z',
          stopped_at: null,
          last_node_executed: 'Webhook Trigger',
          current_nodes: ['LLM Step'],
          save_execution_progress_enabled: true,
          summary: {
            total_steps: 2,
            completed_steps: 1,
            running_steps: 1,
            waiting_steps: 0,
            error_steps: 0,
            skipped_steps: 0,
            pending_steps: 0,
            progress_percent: 50,
          },
          nodes: [],
          error_handler_nodes: [],
        };
      },
    };

    const fakeProject: Project = {
      id: 'proj-1',
      name: 'AI 리포트',
      description: '설명',
      color: 'indigo',
      created_at: '2026-12-18T09:00:00.000Z',
      updated_at: '2026-12-18T09:00:00.000Z',
    };

    const projectGateway: ProjectGateway = {
      listProjects: async () => [fakeProject],
      createProject: async (input) => {
        calls.push(`createProject:${input.name}`);
        return { ...fakeProject, name: input.name };
      },
      updateProject: async (id, input) => {
        calls.push(`updateProject:${id}:${input.name ?? ''}`);
        return { ...fakeProject, name: input.name ?? fakeProject.name };
      },
      deleteProject: async (id) => {
        calls.push(`deleteProject:${id}`);
      },
    };

    const settingsGateway: SettingsGateway = {
      getSettings: async () => ({
        n8n_base_url: 'http://n8n:5678',
        n8n_public_url: 'http://localhost:5678',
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
    };

    const container = buildFrontendContainer({
      jobGateway,
      projectGateway,
      settingsGateway,
      notifier,
      clock: fixedClock,
      hostEnv: remoteHost,
    });

    return { container, calls, notifier };
  }

  it('submits swipe decision without emitting notifications', async () => {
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
    assert.deepEqual(calls, ['decision:job-1:cp-1:approve', 'decision:job-1:cp-2:discard']);
    assert.equal(received.length, 0);
  });

  it('triggers single or multiple selected next steps and notifies user', async () => {
    const { container, calls, notifier } = createTestContainer();
    const received: string[] = [];
    const unsubscribe = notifier.subscribe((items) => {
      if (items[0]) received.push(`${items[0].variant}:${items[0].message}`);
    });

    await container.useCases.jobs.triggerNextSteps('job-1', { action_ids: ['step-a'] });
    await container.useCases.jobs.triggerNextSteps('job-1', { action_ids: ['step-a', 'step-b'] });

    unsubscribe();
    notifier.clear();
    assert.deepEqual(calls, ['nextSteps:job-1:step-a', 'nextSteps:job-1:step-a,step-b']);
    assert.ok(received.includes("success:'블로그 발행' 단계를 실행했습니다."));
    assert.ok(received.includes('success:선택한 다음 단계 2건을 실행했습니다.'));
  });

  it('resolves external URLs through HostEnvironment port and handles errors via AppError', () => {
    const { container, notifier } = createTestContainer();
    assert.equal(
      container.useCases.settings.resolveExternalUrl('http://localhost:5678/workflow/7'),
      'http://10.0.0.5:5678/workflow/7',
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

  it('manages projects and assigns/unassigns jobs with user notifications', async () => {
    const { container, calls, notifier } = createTestContainer();
    const received: string[] = [];
    const unsub = notifier.subscribe((items) => {
      if (items[0]) received.push(`${items[0].variant}:${items[0].message}`);
    });

    await container.useCases.projects.createProject({ name: 'AI 리포트', color: 'indigo' });
    await container.useCases.projects.updateProject('proj-1', { name: 'AI 주간 리포트' });
    await container.useCases.jobs.assignProject('job-1', 'proj-1', 'AI 주간 리포트');
    await container.useCases.jobs.bulkAssignProject(['job-1', 'job-2'], null);
    await container.useCases.projects.deleteProject('proj-1', 'AI 주간 리포트');

    unsub();
    notifier.clear();

    assert.deepEqual(calls, [
      'createProject:AI 리포트',
      'updateProject:proj-1:AI 주간 리포트',
      'assignProject:job-1:proj-1',
      'bulkAssign:job-1,job-2:null',
      'deleteProject:proj-1',
    ]);
    assert.ok(received.includes("success:'AI 리포트' 프로젝트를 생성했습니다."));
    assert.ok(received.includes("success:'AI 주간 리포트' 프로젝트로 이동했습니다."));
    assert.ok(received.includes('info:2건의 프로젝트 지정을 해제했습니다.'));

    const progress = await container.useCases.jobs.getJobWorkflowProgress('job-1');
    assert.equal(progress.workflow_name, '테스트 워크플로');
    assert.deepEqual(progress.current_nodes, ['LLM Step']);
    assert.ok(calls.includes('workflowProgress:job-1'));
  });
});
