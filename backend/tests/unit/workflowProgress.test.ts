import { describe, expect, it } from 'vitest';
import {
  buildWorkflowProgress,
  normalizeWebhookPath,
  type ExternalExecutionDetail,
  type ExternalWorkflowDefinition,
} from '../../src/domain/entities/workflowProgress.js';

function createLinearVrmWorkflow(): ExternalWorkflowDefinition {
  return {
    id: 'Qo5DnOCoMUaJVrY2',
    name: '[Holobox] 일러스트 → 로컬 VRM 3D 아바타 자동 생성',
    active: true,
    settings: { executionOrder: 'v1', saveExecutionProgress: true },
    nodes: [
      {
        id: 'n1',
        name: 'Webhook Trigger',
        type: 'n8n-nodes-base.webhook',
        position: [160, 220],
        webhookPath: 'holobox-avatar-vrm',
      },
      {
        id: 'n2',
        name: 'Execute Workflow Trigger',
        type: 'n8n-nodes-base.executeWorkflowTrigger',
        position: [160, 400],
      },
      {
        id: 'n3',
        name: 'Prepare VRM Build Spec Prompt',
        type: 'n8n-nodes-base.code',
        position: [420, 300],
        onError: 'continueErrorOutput',
      },
      {
        id: 'n4',
        name: 'Review VRM Spec & Guide (LLM)',
        type: 'n8n-nodes-base.httpRequest',
        position: [680, 300],
        onError: 'continueErrorOutput',
      },
      {
        id: 'n5',
        name: 'Run Local Image-to-VRM Pipeline',
        type: 'n8n-nodes-base.httpRequest',
        position: [940, 300],
        onError: 'continueErrorOutput',
      },
      {
        id: 'n6',
        name: 'Push Feed to Kok',
        type: 'n8n-nodes-base.httpRequest',
        position: [1200, 300],
        onError: 'continueErrorOutput',
      },
      {
        id: 'e1',
        name: 'Collect Failure Detail',
        type: 'n8n-nodes-base.code',
        position: [160, 660],
      },
      {
        id: 'e2',
        name: 'Has Job ID?',
        type: 'n8n-nodes-base.if',
        position: [380, 660],
      },
      {
        id: 'e3',
        name: 'Report Failure to Kok',
        type: 'n8n-nodes-base.httpRequest',
        position: [600, 660],
      },
    ],
    connections: {
      'Webhook Trigger': {
        main: [[{ node: 'Prepare VRM Build Spec Prompt', type: 'main', index: 0 }]],
      },
      'Execute Workflow Trigger': {
        main: [[{ node: 'Prepare VRM Build Spec Prompt', type: 'main', index: 0 }]],
      },
      'Prepare VRM Build Spec Prompt': {
        main: [
          [{ node: 'Review VRM Spec & Guide (LLM)', type: 'main', index: 0 }],
          [{ node: 'Collect Failure Detail', type: 'main', index: 0 }],
        ],
      },
      'Review VRM Spec & Guide (LLM)': {
        main: [
          [{ node: 'Run Local Image-to-VRM Pipeline', type: 'main', index: 0 }],
          [{ node: 'Collect Failure Detail', type: 'main', index: 0 }],
        ],
      },
      'Run Local Image-to-VRM Pipeline': {
        main: [
          [{ node: 'Push Feed to Kok', type: 'main', index: 0 }],
          [{ node: 'Collect Failure Detail', type: 'main', index: 0 }],
        ],
      },
      'Push Feed to Kok': {
        main: [[], [{ node: 'Collect Failure Detail', type: 'main', index: 0 }]],
      },
      'Collect Failure Detail': {
        main: [[{ node: 'Has Job ID?', type: 'main', index: 0 }]],
      },
      'Has Job ID?': {
        main: [[{ node: 'Report Failure to Kok', type: 'main', index: 0 }], []],
      },
    },
  };
}

describe('WorkflowProgress domain logic', () => {
  it('normalizes webhook URLs and relative paths consistently', () => {
    expect(normalizeWebhookPath('/webhook/holobox-avatar-vrm')).toBe('holobox-avatar-vrm');
    expect(normalizeWebhookPath('http://localhost:5678/webhook/holobox-avatar-vrm/')).toBe(
      'holobox-avatar-vrm',
    );
    expect(normalizeWebhookPath('/webhook-test/custom/path?foo=1')).toBe('custom/path');
    expect(normalizeWebhookPath('holobox-avatar-vrm')).toBe('holobox-avatar-vrm');
    expect(normalizeWebhookPath('   ')).toBeNull();
  });

  it('tracks completed, active (nodeExecutionStack), pending nodes and separates error handlers', () => {
    const workflow = createLinearVrmWorkflow();
    const execution: ExternalExecutionDetail = {
      id: 'exec-77',
      workflowId: workflow.id,
      status: 'running',
      finished: false,
      startedAt: '2026-12-20T01:00:00.000Z',
      stoppedAt: null,
      lastNodeExecuted: 'Review VRM Spec & Guide (LLM)',
      nodeExecutionStack: ['Run Local Image-to-VRM Pipeline'],
      triggerJobId: 'job-1',
      runData: {
        'Webhook Trigger': [
          {
            startTime: 1700000000000,
            executionTime: 12,
            executionStatus: 'success',
            errorMessage: null,
            nonEmptyOutputIndices: [0],
          },
        ],
        'Prepare VRM Build Spec Prompt': [
          {
            startTime: 1700000000020,
            executionTime: 25,
            executionStatus: 'success',
            errorMessage: null,
            nonEmptyOutputIndices: [0],
          },
        ],
        'Review VRM Spec & Guide (LLM)': [
          {
            startTime: 1700000000050,
            executionTime: 3200,
            executionStatus: 'success',
            errorMessage: null,
            nonEmptyOutputIndices: [0],
          },
        ],
      },
    };

    const progress = buildWorkflowProgress({
      workflow,
      execution,
      n8nPublicUrl: 'http://localhost:5678',
    });

    expect(progress.available).toBe(true);
    expect(progress.availability).toBe('live');
    expect(progress.currentNodes).toEqual(['Run Local Image-to-VRM Pipeline']);
    expect(progress.errorHandlerNodes.map((n) => n.name)).toEqual([
      'Collect Failure Detail',
      'Has Job ID?',
      'Report Failure to Kok',
    ]);
    // Main nodes: 5 active steps (Execute Workflow Trigger is unused -> skipped)
    expect(progress.summary.totalSteps).toBe(5);
    expect(progress.summary.completedSteps).toBe(3);
    expect(progress.summary.runningSteps).toBe(1);
    expect(progress.summary.pendingSteps).toBe(1);
    expect(progress.summary.skippedSteps).toBe(1);
    expect(progress.summary.progressPercent).toBe(60);

    const activeNode = progress.nodes.find((n) => n.name === 'Run Local Image-to-VRM Pipeline');
    expect(activeNode?.status).toBe('running');
    expect(activeNode?.inferred).toBe(false);
    expect(progress.executionUrl).toBe(
      'http://localhost:5678/workflow/Qo5DnOCoMUaJVrY2/executions/exec-77',
    );
  });

  it('infers next running node from lastNodeExecuted when nodeExecutionStack is empty', () => {
    const workflow = createLinearVrmWorkflow();
    const execution: ExternalExecutionDetail = {
      id: 'exec-78',
      workflowId: workflow.id,
      status: 'running',
      finished: false,
      startedAt: '2026-12-20T01:00:00.000Z',
      stoppedAt: null,
      lastNodeExecuted: 'Prepare VRM Build Spec Prompt',
      nodeExecutionStack: [],
      triggerJobId: 'job-1',
      runData: {
        'Webhook Trigger': [
          {
            startTime: 1700000000000,
            executionTime: 10,
            executionStatus: 'success',
            errorMessage: null,
            nonEmptyOutputIndices: [0],
          },
        ],
        'Prepare VRM Build Spec Prompt': [
          {
            startTime: 1700000000020,
            executionTime: 30,
            executionStatus: 'success',
            errorMessage: null,
            nonEmptyOutputIndices: [0],
          },
        ],
      },
    };

    const progress = buildWorkflowProgress({ workflow, execution });
    expect(progress.currentNodes).toEqual(['Review VRM Spec & Guide (LLM)']);
    const inferredNode = progress.nodes.find((n) => n.name === 'Review VRM Spec & Guide (LLM)');
    expect(inferredNode?.status).toBe('running');
    expect(inferredNode?.inferred).toBe(true);
    // Error branch should NOT be inferred as running because nonEmptyOutputIndices only has [0]
    expect(progress.errorHandlerNodes.every((n) => n.status === 'pending')).toBe(true);
  });

  it('marks unselected conditional branches as skipped and excludes them from progress denominator', () => {
    const workflow: ExternalWorkflowDefinition = {
      id: 'wf-branch',
      name: 'Branch Workflow',
      active: true,
      settings: { saveExecutionProgress: true },
      nodes: [
        { id: 't', name: 'Webhook Trigger', type: 'n8n-nodes-base.webhook', position: [100, 200] },
        { id: 'if1', name: 'Has Source Video?', type: 'n8n-nodes-base.if', position: [300, 200] },
        {
          id: 'yes',
          name: 'Extract Video Motion (VRMA)',
          type: 'n8n-nodes-base.httpRequest',
          position: [500, 100],
        },
        {
          id: 'no',
          name: 'Skip Video Extraction',
          type: 'n8n-nodes-base.code',
          position: [500, 300],
        },
        {
          id: 'merge',
          name: 'Merge Motion Result',
          type: 'n8n-nodes-base.code',
          position: [700, 200],
        },
      ],
      connections: {
        'Webhook Trigger': { main: [[{ node: 'Has Source Video?', type: 'main', index: 0 }]] },
        'Has Source Video?': {
          main: [
            [{ node: 'Extract Video Motion (VRMA)', type: 'main', index: 0 }],
            [{ node: 'Skip Video Extraction', type: 'main', index: 0 }],
          ],
        },
        'Extract Video Motion (VRMA)': {
          main: [[{ node: 'Merge Motion Result', type: 'main', index: 0 }]],
        },
        'Skip Video Extraction': {
          main: [[{ node: 'Merge Motion Result', type: 'main', index: 0 }]],
        },
      },
    };

    const execution: ExternalExecutionDetail = {
      id: 'exec-branch-1',
      workflowId: 'wf-branch',
      status: 'running',
      finished: false,
      startedAt: '2026-12-20T01:00:00.000Z',
      stoppedAt: null,
      lastNodeExecuted: 'Has Source Video?',
      nodeExecutionStack: [],
      triggerJobId: 'job-b',
      runData: {
        'Webhook Trigger': [
          {
            startTime: 1000,
            executionTime: 5,
            executionStatus: 'success',
            errorMessage: null,
            nonEmptyOutputIndices: [0],
          },
        ],
        'Has Source Video?': [
          {
            startTime: 1010,
            executionTime: 2,
            executionStatus: 'success',
            errorMessage: null,
            nonEmptyOutputIndices: [1], // False branch selected
          },
        ],
      },
    };

    const progress = buildWorkflowProgress({ workflow, execution });
    const skippedNode = progress.nodes.find((n) => n.name === 'Extract Video Motion (VRMA)');
    const runningNode = progress.nodes.find((n) => n.name === 'Skip Video Extraction');
    const mergeNode = progress.nodes.find((n) => n.name === 'Merge Motion Result');

    expect(skippedNode?.status).toBe('skipped');
    expect(skippedNode?.branchLabel).toBe('True');
    expect(runningNode?.status).toBe('running');
    expect(runningNode?.branchLabel).toBe('False');
    expect(mergeNode?.status).toBe('pending');
    expect(progress.summary.totalSteps).toBe(4);
    expect(progress.summary.completedSteps).toBe(2);
    expect(progress.summary.skippedSteps).toBe(1);
    expect(progress.summary.progressPercent).toBe(50);
  });

  it('reports no_progress_data when running execution has empty runData and empty stack', () => {
    const workflow = createLinearVrmWorkflow();
    workflow.settings.saveExecutionProgress = false;

    const execution: ExternalExecutionDetail = {
      id: 'exec-empty',
      workflowId: workflow.id,
      status: 'running',
      finished: false,
      startedAt: '2026-12-20T01:00:00.000Z',
      stoppedAt: null,
      lastNodeExecuted: null,
      nodeExecutionStack: [],
      triggerJobId: null,
      runData: {},
    };

    const progress = buildWorkflowProgress({ workflow, execution });
    expect(progress.available).toBe(true);
    expect(progress.availability).toBe('no_progress_data');
    expect(progress.saveExecutionProgressEnabled).toBe(false);
    expect(progress.reason).toContain('saveExecutionProgress');
    expect(progress.nodes.length).toBeGreaterThan(0);
  });

  it('handles cyclic workflows safely without infinite loops', () => {
    const workflow: ExternalWorkflowDefinition = {
      id: 'wf-loop',
      name: 'Loop Batch',
      active: true,
      settings: {},
      nodes: [
        { id: 't', name: 'Start', type: 'n8n-nodes-base.manualTrigger', position: [100, 100] },
        { id: 'a', name: 'Check Queue', type: 'n8n-nodes-base.code', position: [300, 100] },
        { id: 'b', name: 'Process Item', type: 'n8n-nodes-base.httpRequest', position: [500, 100] },
      ],
      connections: {
        Start: { main: [[{ node: 'Check Queue', type: 'main', index: 0 }]] },
        'Check Queue': { main: [[{ node: 'Process Item', type: 'main', index: 0 }]] },
        'Process Item': { main: [[{ node: 'Check Queue', type: 'main', index: 0 }]] },
      },
    };

    const progress = buildWorkflowProgress({ workflow, execution: null });
    expect(progress.availability).toBe('workflow_only');
    expect(progress.nodes.map((n) => n.name)).toEqual(['Start', 'Check Queue', 'Process Item']);
  });
});
