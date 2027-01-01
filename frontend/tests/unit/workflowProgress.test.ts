import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatDurationMs,
  formatElapsedSince,
  shouldDefaultExpandWorkflowProgress,
  shouldPollWorkflowProgress,
  type JobWorkflowProgress,
} from '../../src/domain/entities/workflowProgress.ts';

describe('WorkflowProgress frontend domain helpers', () => {
  it('expands workflow panel by default only for running, failed, and queued jobs', () => {
    assert.equal(shouldDefaultExpandWorkflowProgress('running'), true);
    assert.equal(shouldDefaultExpandWorkflowProgress('failed'), true);
    assert.equal(shouldDefaultExpandWorkflowProgress('queued'), true);
    assert.equal(shouldDefaultExpandWorkflowProgress('waiting_review'), false);
    assert.equal(shouldDefaultExpandWorkflowProgress('completed'), false);
    assert.equal(shouldDefaultExpandWorkflowProgress('discarded'), false);
  });

  it('polls workflow progress while job or execution is active', () => {
    assert.equal(shouldPollWorkflowProgress('running'), true);
    assert.equal(shouldPollWorkflowProgress('queued'), true);
    assert.equal(shouldPollWorkflowProgress('completed'), false);

    const runningProgress = {
      execution_status: 'running',
    } as JobWorkflowProgress;
    assert.equal(shouldPollWorkflowProgress('waiting_review', runningProgress), true);

    const finishedProgress = {
      execution_status: 'success',
    } as JobWorkflowProgress;
    assert.equal(shouldPollWorkflowProgress('completed', finishedProgress), false);
  });

  it('formats durations and elapsed time cleanly', () => {
    assert.equal(formatDurationMs(null), '');
    assert.equal(formatDurationMs(420), '420ms');
    assert.equal(formatDurationMs(2350), '2.4s');
    assert.equal(formatDurationMs(18200), '18s');
    assert.equal(formatDurationMs(95000), '1분 35초');
    assert.equal(formatDurationMs(120000), '2분');
    assert.equal(formatDurationMs(3720000), '1시간 2분');

    const nowMs = Date.parse('2026-12-20T01:02:15.000Z');
    assert.equal(formatElapsedSince('2026-12-20T01:00:00.000Z', nowMs), '2분 15초');
    assert.equal(formatElapsedSince(null, nowMs), '');
  });
});
