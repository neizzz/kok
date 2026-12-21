import { describe, expect, it } from 'vitest';
import { Checkpoint } from '../../src/domain/entities/checkpoint.js';
import { inferJobTitle, Job } from '../../src/domain/entities/job.js';
import { ConflictError, NotFoundError, ValidationError } from '../../src/domain/errors.js';

describe('Domain Entities (pure unit tests — zero DB/HTTP)', () => {
  it('enforces Checkpoint decision invariants (pending & allowed actions)', () => {
    const now = new Date('2026-12-15T00:00:00Z');
    const cp = new Checkpoint({
      id: 'cp-1',
      jobId: 'job-1',
      version: 1,
      stepKey: 'review',
      stepName: '피드 검토',
      resumeUrl: '',
      n8nExecutionId: 'exec-1',
      status: 'pending',
      artifact: { contentType: 'markdown', title: 'v1', body: '# 초안', media: [], metadata: {} },
      availableActions: ['approve', 'discard'],
      decision: null,
      createdAt: now,
      decidedAt: null,
    });

    expect(() =>
      cp.applyDecision(
        { action: 'revise', feedback: '다시 써줘', editedArtifact: null, extraParams: {} },
        now,
      ),
    ).toThrow(ValidationError);

    const approved = cp.applyDecision(
      { action: 'approve', feedback: '좋습니다', editedArtifact: null, extraParams: {} },
      now,
    );
    expect(approved.status).toBe('approved');
    expect(approved.decidedAt).toEqual(now);

    expect(() =>
      approved.applyDecision(
        { action: 'discard', feedback: '', editedArtifact: null, extraParams: {} },
        now,
      ),
    ).toThrow(ConflictError);
  });

  it('protects terminal Job statuses during external execution sync and resolves next steps', () => {
    const now = new Date('2026-12-15T00:00:00Z');
    const running = Job.start({
      id: 'job-1',
      sourceName: '뉴스 요약',
      title: inferJobTitle({
        artifactTitle: 'Clean Arch 요약',
        sourceName: '뉴스 요약',
        jobId: 'job-1',
      }),
      inputs: {},
      nextSteps: [
        {
          id: 'publish-blog',
          label: '블로그 발행',
          description: '노션/티스토리 발행',
          webhookUrl: '/webhook/publish-blog',
          n8nWorkflowId: 'wf-2',
        },
      ],
      now,
    }).attachExecutionId('exec-99', now);

    expect(running.title).toBe('Clean Arch 요약');
    expect(running.findNextStep('publish-blog').label).toBe('블로그 발행');
    expect(() => running.findNextStep('missing-step')).toThrow(NotFoundError);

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
});
