import { describe, expect, it } from 'vitest';
import { Blueprint, slugify } from '../../src/domain/entities/blueprint.js';
import { Checkpoint } from '../../src/domain/entities/checkpoint.js';
import { inferJobTitle, Job } from '../../src/domain/entities/job.js';
import { ConflictError, ValidationError } from '../../src/domain/errors.js';

describe('Domain Entities (pure unit tests — zero DB/HTTP)', () => {
  it('slugifies Korean and ASCII names with fallback', () => {
    expect(slugify('기술 블로그 HITL!!', 'abc123')).toBe('기술-블로그-hitl');
    expect(slugify('   !!!   ', 'abc123')).toBe('blueprint-abc123');
  });

  it('enforces Checkpoint decision invariants (pending & allowed actions)', () => {
    const now = new Date('2026-12-15T00:00:00Z');
    const cp = new Checkpoint({
      id: 'cp-1',
      jobId: 'job-1',
      version: 1,
      stepKey: 'review',
      stepName: '초안 검토',
      resumeUrl: 'http://localhost:5678/webhook-waiting/1',
      n8nExecutionId: 'exec-1',
      status: 'pending',
      artifact: { contentType: 'markdown', title: 'v1', body: '# 초안', media: [], metadata: {} },
      availableActions: ['approve', 'discard'],
      decision: null,
      createdAt: now,
      decidedAt: null,
    });

    // Disallowed action throws ValidationError
    expect(() =>
      cp.applyDecision(
        { action: 'revise', feedback: '다시 써줘', editedArtifact: null, extraParams: {} },
        now,
      ),
    ).toThrow(ValidationError);

    // Allowed action succeeds
    const approved = cp.applyDecision(
      { action: 'approve', feedback: '좋습니다', editedArtifact: null, extraParams: {} },
      now,
    );
    expect(approved.status).toBe('approved');
    expect(approved.decidedAt).toEqual(now);

    // Second decision throws ConflictError
    expect(() =>
      approved.applyDecision(
        { action: 'discard', feedback: '', editedArtifact: null, extraParams: {} },
        now,
      ),
    ).toThrow(ConflictError);
  });

  it('protects terminal Job statuses during external execution sync', () => {
    const now = new Date('2026-12-15T00:00:00Z');
    const running = Job.start({
      id: 'job-1',
      blueprintId: 'bp-1',
      blueprintName: 'Blog',
      title: inferJobTitle({ inputs: { topic: 'Clean Arch' }, blueprintName: 'Blog', jobId: 'job-1' }),
      inputs: { topic: 'Clean Arch' },
      now,
    }).attachExecutionId('exec-99', now);

    expect(running.title).toBe('Clean Arch');

    const failed = running.applyExternalExecutionStatus('error', now);
    expect(failed?.status).toBe('failed');
    expect(failed?.errorMessage).toContain('exec-99');

    const completed = running.markCompleted(
      { contentType: 'markdown', title: 'Final', body: 'Done', media: [], metadata: {} },
      'exec-99',
      now,
    );
    expect(completed.applyExternalExecutionStatus('error', now)).toBeNull();
    expect(completed.applyExternalExecutionStatus('canceled', now)).toBeNull();
  });

  it('requires linked workflow before cloning a Blueprint', () => {
    const now = new Date('2026-12-15T00:00:00Z');
    const bp = new Blueprint({
      id: 'bp-1',
      name: 'No WF',
      slug: 'no-wf',
      description: '',
      category: 'general',
      n8nWorkflowId: null,
      n8nWorkflowName: null,
      triggerWebhookUrl: '/webhook/test',
      inputSchema: [],
      followUpActions: [],
      createdAt: now,
      updatedAt: now,
    });

    expect(() => bp.requireLinkedWorkflowId()).toThrow(ValidationError);
  });
});
