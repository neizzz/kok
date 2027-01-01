import { NotFoundError } from '../errors.js';
import { createEmptyArtifact, type Artifact } from './artifact.js';
import type { Checkpoint, DecisionAction } from './checkpoint.js';

export type JobStatus =
  | 'queued'
  | 'running'
  | 'waiting_review'
  | 'completed'
  | 'discarded'
  | 'failed';

export type ExecutionMode = 'immediate' | 'nightly';

export interface NextStepAction {
  id: string;
  label: string;
  description: string;
  webhookUrl: string;
  n8nWorkflowId: string | null;
}

export interface JobProps {
  id: string;
  projectId: string | null;
  sourceName: string;
  n8nWorkflowId: string | null;
  parentJobId: string | null;
  triggerActionLabel: string | null;
  title: string;
  status: JobStatus;
  inputs: Record<string, unknown>;
  nextSteps: NextStepAction[];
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
  artifactTitle?: string | null;
  inputs?: Record<string, unknown>;
  sourceName: string;
  jobId: string;
}): string {
  if (params.explicitTitle && params.explicitTitle.trim()) {
    return params.explicitTitle.trim();
  }
  if (params.artifactTitle && params.artifactTitle.trim()) {
    return params.artifactTitle.trim();
  }
  const topicOrTitle = String(params.inputs?.topic ?? params.inputs?.title ?? '').trim();
  if (topicOrTitle) {
    return topicOrTitle;
  }
  return `${params.sourceName} #${params.jobId.slice(0, 6)}`;
}

export class Job {
  private readonly props: JobProps;

  constructor(props: JobProps) {
    this.props = {
      ...props,
      nextSteps: props.nextSteps.map((step) => ({ ...step })),
    };
  }

  static start(params: {
    id: string;
    projectId?: string | null;
    sourceName: string;
    n8nWorkflowId?: string | null;
    title: string;
    inputs: Record<string, unknown>;
    nextSteps?: NextStepAction[];
    now: Date;
    parentJobId?: string | null;
    triggerActionLabel?: string | null;
    n8nExecutionId?: string | null;
  }): Job {
    return new Job({
      id: params.id,
      projectId: params.projectId ?? null,
      sourceName: params.sourceName.trim() || 'n8n',
      n8nWorkflowId: params.n8nWorkflowId ?? null,
      parentJobId: params.parentJobId ?? null,
      triggerActionLabel: params.triggerActionLabel ?? null,
      title: params.title,
      status: 'running',
      inputs: params.inputs,
      nextSteps: params.nextSteps ?? [],
      n8nExecutionId: params.n8nExecutionId ?? null,
      currentCheckpointId: null,
      finalArtifact: null,
      errorMessage: null,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  static queue(params: {
    id: string;
    projectId?: string | null;
    sourceName: string;
    n8nWorkflowId?: string | null;
    title: string;
    inputs: Record<string, unknown>;
    nextSteps?: NextStepAction[];
    now: Date;
    parentJobId?: string | null;
    triggerActionLabel?: string | null;
  }): Job {
    return new Job({
      id: params.id,
      projectId: params.projectId ?? null,
      sourceName: params.sourceName.trim() || 'n8n',
      n8nWorkflowId: params.n8nWorkflowId ?? null,
      parentJobId: params.parentJobId ?? null,
      triggerActionLabel: params.triggerActionLabel ?? null,
      title: params.title,
      status: 'queued',
      inputs: params.inputs,
      nextSteps: params.nextSteps ?? [],
      n8nExecutionId: null,
      currentCheckpointId: null,
      finalArtifact: null,
      errorMessage: null,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  markRunning(now: Date): Job {
    return new Job({
      ...this.toProps(),
      status: 'running',
      errorMessage: null,
      updatedAt: now,
    });
  }

  get id(): string {
    return this.props.id;
  }
  get projectId(): string | null {
    return this.props.projectId;
  }
  get sourceName(): string {
    return this.props.sourceName;
  }
  get n8nWorkflowId(): string | null {
    return this.props.n8nWorkflowId;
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
  get nextSteps(): NextStepAction[] {
    return this.props.nextSteps;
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
    return {
      ...this.props,
      nextSteps: this.props.nextSteps.map((step) => ({ ...step })),
    };
  }

  findNextStep(actionId: string): NextStepAction {
    const matched = this.props.nextSteps.find((step) => step.id === actionId);
    if (!matched) {
      throw new NotFoundError(`Next step '${actionId}' not found on job '${this.props.id}'`);
    }
    return matched;
  }

  attachExecutionId(executionId: string, now: Date): Job {
    return new Job({
      ...this.toProps(),
      n8nExecutionId: executionId,
      updatedAt: now,
    });
  }

  attachWorkflowContext(
    params: { n8nWorkflowId?: string | null; n8nExecutionId?: string | null },
    now: Date,
  ): Job {
    const nextWorkflowId = params.n8nWorkflowId ?? this.props.n8nWorkflowId;
    const nextExecutionId = params.n8nExecutionId ?? this.props.n8nExecutionId;
    if (
      nextWorkflowId === this.props.n8nWorkflowId &&
      nextExecutionId === this.props.n8nExecutionId
    ) {
      return this;
    }
    return new Job({
      ...this.toProps(),
      n8nWorkflowId: nextWorkflowId,
      n8nExecutionId: nextExecutionId,
      updatedAt: now,
    });
  }

  getTriggerWebhookUrl(): string | null {
    const direct = this.props.inputs._trigger_webhook_url;
    if (typeof direct === 'string' && direct.trim()) {
      return direct.trim();
    }
    const scheduled = this.props.inputs._scheduled_dispatch;
    if (scheduled && typeof scheduled === 'object') {
      const url = (scheduled as Record<string, unknown>).webhook_url;
      if (typeof url === 'string' && url.trim()) {
        return url.trim();
      }
    }
    return null;
  }

  assignProject(projectId: string | null, now: Date): Job {
    return new Job({
      ...this.toProps(),
      projectId,
      updatedAt: now,
    });
  }

  enterWaitingReview(
    checkpointId: string,
    executionId: string | null,
    now: Date,
    nextSteps?: NextStepAction[],
  ): Job {
    return new Job({
      ...this.toProps(),
      status: 'waiting_review',
      currentCheckpointId: checkpointId,
      errorMessage: null,
      n8nExecutionId: executionId ?? this.props.n8nExecutionId,
      nextSteps: nextSteps && nextSteps.length > 0 ? nextSteps : this.props.nextSteps,
      updatedAt: now,
    });
  }

  applyDecisionOutcome(
    action: DecisionAction,
    warning: string | null,
    now: Date,
    completedArtifact?: Artifact | null,
  ): Job {
    if (action === 'discard') {
      return new Job({
        ...this.toProps(),
        status: 'discarded',
        currentCheckpointId: null,
        errorMessage: warning ?? this.props.errorMessage,
        updatedAt: now,
      });
    }

    if (action === 'approve' && completedArtifact) {
      return new Job({
        ...this.toProps(),
        status: 'completed',
        currentCheckpointId: null,
        finalArtifact: completedArtifact,
        errorMessage: warning ?? null,
        updatedAt: now,
      });
    }

    return new Job({
      ...this.toProps(),
      status: 'running',
      currentCheckpointId: null,
      errorMessage: warning ?? this.props.errorMessage,
      updatedAt: now,
    });
  }

  markCompleted(
    finalArtifact: Artifact,
    executionId: string | null,
    now: Date,
    nextSteps?: NextStepAction[],
  ): Job {
    return new Job({
      ...this.toProps(),
      status: 'completed',
      currentCheckpointId: null,
      finalArtifact,
      errorMessage: null,
      n8nExecutionId: executionId ?? this.props.n8nExecutionId,
      nextSteps: nextSteps && nextSteps.length > 0 ? nextSteps : this.props.nextSteps,
      updatedAt: now,
    });
  }

  markDiscarded(now: Date): Job {
    return new Job({
      ...this.toProps(),
      status: 'discarded',
      currentCheckpointId: null,
      updatedAt: now,
    });
  }

  markFailed(errorMessage: string, executionId: string | null, now: Date): Job {
    return new Job({
      ...this.toProps(),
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
        ...this.toProps(),
        status: 'failed',
        errorMessage: `n8n execution ${this.props.n8nExecutionId} ended with status '${normalized}'`,
        updatedAt: now,
      });
    }
    if (normalized === 'canceled') {
      return new Job({
        ...this.toProps(),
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
