import { ConflictError, ValidationError } from '../errors.js';
import type { Artifact } from './artifact.js';

export type CheckpointStatus = 'pending' | 'approved' | 'revised' | 'discarded' | 'expired';
export type DecisionAction = 'approve' | 'revise' | 'discard';

export const DEFAULT_AVAILABLE_ACTIONS: DecisionAction[] = ['approve', 'revise', 'discard'];

export interface Decision {
  action: DecisionAction;
  feedback: string;
  editedArtifact: Artifact | null;
  extraParams: Record<string, unknown>;
}

export interface CheckpointProps {
  id: string;
  jobId: string;
  version: number;
  stepKey: string;
  stepName: string;
  resumeUrl: string;
  n8nExecutionId: string | null;
  status: CheckpointStatus;
  artifact: Artifact;
  availableActions: DecisionAction[];
  decision: Decision | null;
  createdAt: Date;
  decidedAt: Date | null;
}

const ACTION_TO_STATUS: Record<DecisionAction, CheckpointStatus> = {
  approve: 'approved',
  revise: 'revised',
  discard: 'discarded',
};

export class Checkpoint {
  private readonly props: CheckpointProps;

  constructor(props: CheckpointProps) {
    this.props = {
      ...props,
      availableActions:
        props.availableActions.length > 0
          ? [...props.availableActions]
          : [...DEFAULT_AVAILABLE_ACTIONS],
    };
  }

  get id(): string {
    return this.props.id;
  }
  get jobId(): string {
    return this.props.jobId;
  }
  get version(): number {
    return this.props.version;
  }
  get stepKey(): string {
    return this.props.stepKey;
  }
  get stepName(): string {
    return this.props.stepName;
  }
  get resumeUrl(): string {
    return this.props.resumeUrl;
  }
  get n8nExecutionId(): string | null {
    return this.props.n8nExecutionId;
  }
  get status(): CheckpointStatus {
    return this.props.status;
  }
  get artifact(): Artifact {
    return this.props.artifact;
  }
  get availableActions(): DecisionAction[] {
    return this.props.availableActions;
  }
  get decision(): Decision | null {
    return this.props.decision;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get decidedAt(): Date | null {
    return this.props.decidedAt;
  }

  toProps(): CheckpointProps {
    return {
      ...this.props,
      availableActions: [...this.props.availableActions],
    };
  }

  validateDecision(action: DecisionAction): void {
    if (this.props.status !== 'pending') {
      throw new ConflictError(`Checkpoint is already '${this.props.status}'`);
    }
    if (!this.props.availableActions.includes(action)) {
      throw new ValidationError(`Action '${action}' is not allowed for this checkpoint`);
    }
  }

  applyDecision(decision: Decision, now: Date): Checkpoint {
    this.validateDecision(decision.action);
    return new Checkpoint({
      ...this.toProps(),
      status: ACTION_TO_STATUS[decision.action],
      decision,
      decidedAt: now,
    });
  }

  resolveEffectiveArtifact(): Artifact {
    return this.props.decision?.editedArtifact ?? this.props.artifact;
  }
}
