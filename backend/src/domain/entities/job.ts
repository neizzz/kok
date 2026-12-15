import { createEmptyArtifact, type Artifact } from './artifact.js';
import type { Checkpoint, DecisionAction } from './checkpoint.js';

export type JobStatus =
  | 'queued'
  | 'running'
  | 'waiting_review'
  | 'completed'
  | 'discarded'
  | 'failed';

export interface JobProps {
  id: string;
  blueprintId: string;
  blueprintName: string;
  parentJobId: string | null;
  triggerActionLabel: string | null;
  title: string;
  status: JobStatus;
  inputs: Record<string, unknown>;
  n8nExecutionId: string | null;
  currentCheckpointId: string | null;
  finalArtifact: Artifact | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobStats {
  total: number;
  queued: number;
  running: number;
  waitingReview: number;
  completed: number;
  discarded: number;
  failed: number;
}

export function inferJobTitle(params: {
  explicitTitle?: string | null;
  inputs: Record<string, unknown>;
  blueprintName: string;
  jobId: string;
}): string {
  if (params.explicitTitle && params.explicitTitle.trim()) {
    return params.explicitTitle;
  }
  const topicOrTitle = String(params.inputs.topic ?? params.inputs.title ?? '').trim();
  if (topicOrTitle) {
    return topicOrTitle;
  }
  return `${params.blueprintName} #${params.jobId.slice(0, 6)}`;
}

export class Job {
  private readonly props: JobProps;

  constructor(props: JobProps) {
    this.props = { ...props };
  }

  static start(params: {
    id: string;
    blueprintId: string;
    blueprintName: string;
    title: string;
    inputs: Record<string, unknown>;
    now: Date;
    parentJobId?: string | null;
    triggerActionLabel?: string | null;
  }): Job {
    return new Job({
      id: params.id,
      blueprintId: params.blueprintId,
      blueprintName: params.blueprintName,
      parentJobId: params.parentJobId ?? null,
      triggerActionLabel: params.triggerActionLabel ?? null,
      title: params.title,
      status: 'running',
      inputs: params.inputs,
      n8nExecutionId: null,
      currentCheckpointId: null,
      finalArtifact: null,
      errorMessage: null,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  get id(): string {
    return this.props.id;
  }
  get blueprintId(): string {
    return this.props.blueprintId;
  }
  get blueprintName(): string {
    return this.props.blueprintName;
  }
  get parentJobId(): string | null {
    return this.props.parentJobId;
  }
  get triggerActionLabel(): string | null {
    return this.props.triggerActionLabel;
  }
  get title(): string {
    return this.props.title;
  }
  get status(): JobStatus {
    return this.props.status;
  }
  get inputs(): Record<string, unknown> {
    return this.props.inputs;
  }
  get n8nExecutionId(): string | null {
    return this.props.n8nExecutionId;
  }
  get currentCheckpointId(): string | null {
    return this.props.currentCheckpointId;
  }
  get finalArtifact(): Artifact | null {
    return this.props.finalArtifact;
  }
  get errorMessage(): string | null {
    return this.props.errorMessage;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toProps(): JobProps {
    return { ...this.props };
  }

  attachExecutionId(executionId: string, now: Date): Job {
    return new Job({
      ...this.props,
      n8nExecutionId: executionId,
      updatedAt: now,
    });
  }

  enterWaitingReview(checkpointId: string, executionId: string | null, now: Date): Job {
    return new Job({
      ...this.props,
      status: 'waiting_review',
      currentCheckpointId: checkpointId,
      errorMessage: null,
      n8nExecutionId: executionId ?? this.props.n8nExecutionId,
      updatedAt: now,
    });
  }

  applyDecisionOutcome(action: DecisionAction, warning: string | null, now: Date): Job {
    return new Job({
      ...this.props,
      status: action === 'discard' ? 'discarded' : 'running',
      currentCheckpointId: null,
      errorMessage: warning ?? this.props.errorMessage,
      updatedAt: now,
    });
  }

  markCompleted(finalArtifact: Artifact, executionId: string | null, now: Date): Job {
    return new Job({
      ...this.props,
      status: 'completed',
      currentCheckpointId: null,
      finalArtifact,
      errorMessage: null,
      n8nExecutionId: executionId ?? this.props.n8nExecutionId,
      updatedAt: now,
    });
  }

  markFailed(errorMessage: string, executionId: string | null, now: Date): Job {
    return new Job({
      ...this.props,
      status: 'failed',
      currentCheckpointId: null,
      errorMessage,
      n8nExecutionId: executionId ?? this.props.n8nExecutionId,
      updatedAt: now,
    });
  }

  applyExternalExecutionStatus(externalStatus: string, now: Date): Job | null {
    const normalized = externalStatus.toLowerCase();
    if (this.props.status === 'completed' || this.props.status === 'discarded') {
      return null;
    }
    if (normalized === 'error' || normalized === 'crashed') {
      return new Job({
        ...this.props,
        status: 'failed',
        errorMessage: `n8n execution ${this.props.n8nExecutionId} ended with status '${normalized}'`,
        updatedAt: now,
      });
    }
    if (normalized === 'canceled') {
      return new Job({
        ...this.props,
        status: 'discarded',
        updatedAt: now,
      });
    }
    return null;
  }

  resolveSourceArtifact(latestCheckpoint: Checkpoint | null): Artifact {
    if (this.props.finalArtifact) {
      return this.props.finalArtifact;
    }
    if (latestCheckpoint) {
      return latestCheckpoint.resolveEffectiveArtifact();
    }
    return createEmptyArtifact(this.props.title);
  }
}
