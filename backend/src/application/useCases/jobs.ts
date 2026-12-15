import type { Artifact } from '../../domain/entities/artifact.js';
import type { Blueprint } from '../../domain/entities/blueprint.js';
import {
  Checkpoint,
  type Decision,
  type DecisionAction,
} from '../../domain/entities/checkpoint.js';
import {
  inferJobTitle,
  Job,
  type JobStats,
  type JobStatus,
} from '../../domain/entities/job.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';
import {
  ExternalEngineError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors.js';
import type {
  BlueprintRepository,
  CheckpointRepository,
  JobRepository,
} from '../ports/repositories.js';
import type { Clock, IdGenerator } from '../ports/system.js';
import type { WorkflowEngineGateway } from '../ports/workflowEngine.js';

export interface JobDetailResult {
  job: Job;
  checkpoints: Checkpoint[];
  childJobs: Job[];
  blueprint: Blueprint | null;
}

export class JobQueryUseCases {
  constructor(
    private readonly jobRepo: JobRepository,
    private readonly checkpointRepo: CheckpointRepository,
    private readonly blueprintRepo: BlueprintRepository,
  ) {}

  async listJobs(params: {
    status?: JobStatus;
    blueprintId?: string;
    limit?: number;
  }): Promise<Job[]> {
    return this.jobRepo.list({
      status: params.status,
      blueprintId: params.blueprintId,
      limit: params.limit ?? 100,
    });
  }

  async getJobStats(): Promise<JobStats> {
    return this.jobRepo.getStats();
  }

  async getJobDetail(jobId: string): Promise<JobDetailResult> {
    const job = await this.jobRepo.findById(jobId);
    if (!job) {
      throw new NotFoundError(`Job '${jobId}' not found`);
    }

    const [checkpoints, childJobs, blueprint] = await Promise.all([
      this.checkpointRepo.findByJobId(jobId, 100),
      this.jobRepo.findByParentJobId(jobId, 50),
      this.blueprintRepo.findById(job.blueprintId),
    ]);

    return { job, checkpoints, childJobs, blueprint };
  }
}

export interface StartJobInput {
  blueprintId: string;
  title?: string | null;
  inputs: Record<string, unknown>;
  settings: RuntimeSettings;
}

export interface TriggerFollowUpInput {
  parentJobId: string;
  actionId?: string | null;
  label?: string | null;
  webhookUrl?: string | null;
  inputs: Record<string, unknown>;
  settings: RuntimeSettings;
}

export class JobExecutionUseCases {
  constructor(
    private readonly jobRepo: JobRepository,
    private readonly checkpointRepo: CheckpointRepository,
    private readonly blueprintRepo: BlueprintRepository,
    private readonly workflowEngine: WorkflowEngineGateway,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
    private readonly jobQueries: JobQueryUseCases,
  ) {}

  async startJob(input: StartJobInput): Promise<Job> {
    const blueprint = await this.blueprintRepo.findById(input.blueprintId);
    if (!blueprint) {
      throw new NotFoundError(`Blueprint '${input.blueprintId}' not found`);
    }

    const now = this.clock.now();
    const jobId = this.idGen.nextId();
    const title = inferJobTitle({
      explicitTitle: input.title,
      inputs: input.inputs,
      blueprintName: blueprint.name,
      jobId,
    });

    let job = Job.start({
      id: jobId,
      blueprintId: blueprint.id,
      blueprintName: blueprint.name,
      title,
      inputs: input.inputs,
      now,
    });
    await this.jobRepo.insert(job);

    const webhookPayload = {
      job_id: jobId,
      blueprint_id: blueprint.id,
      blueprint_slug: blueprint.slug,
      title,
      inputs: input.inputs,
      callback_base_url: input.settings.callbackBaseUrl,
      callback_token: input.settings.webhookSecret,
    };

    try {
      const triggered = await this.workflowEngine.triggerWebhook(
        input.settings,
        blueprint.triggerWebhookUrl,
        webhookPayload,
      );
      if (triggered.executionId) {
        job = job.attachExecutionId(triggered.executionId, this.clock.now());
        await this.jobRepo.update(job);
      }
    } catch (err) {
      if (err instanceof ExternalEngineError) {
        job = job.markFailed(err.message, null, this.clock.now());
        await this.jobRepo.update(job);
      } else {
        throw err;
      }
    }

    return job;
  }

  async triggerFollowUp(input: TriggerFollowUpInput): Promise<Job> {
    const parent = await this.jobRepo.findById(input.parentJobId);
    if (!parent) {
      throw new NotFoundError(`Parent job '${input.parentJobId}' not found`);
    }

    const blueprint = await this.blueprintRepo.findById(parent.blueprintId);
    let webhookUrl = input.webhookUrl ?? null;
    let actionLabel = input.label || '후속 워크플로';

    if (input.actionId && blueprint) {
      const matched = blueprint.findFollowUpAction(input.actionId);
      webhookUrl = matched.webhookUrl;
      actionLabel = input.label || matched.label;
    }

    if (!webhookUrl) {
      throw new ValidationError('Either a valid action_id or webhook_url must be provided.');
    }

    const latestCheckpoint = parent.finalArtifact
      ? null
      : await this.checkpointRepo.findLatestByJobId(parent.id);
    const sourceArtifact = parent.resolveSourceArtifact(latestCheckpoint);

    const now = this.clock.now();
    const childId = this.idGen.nextId();
    const childTitle = `[${actionLabel}] ${parent.title}`;

    let childJob = Job.start({
      id: childId,
      blueprintId: parent.blueprintId,
      blueprintName: parent.blueprintName,
      parentJobId: parent.id,
      triggerActionLabel: actionLabel,
      title: childTitle,
      inputs: input.inputs,
      now,
    });
    await this.jobRepo.insert(childJob);

    const webhookPayload = {
      job_id: childId,
      parent_job_id: parent.id,
      action_id: input.actionId ?? null,
      action_label: actionLabel,
      parent_artifact: {
        content_type: sourceArtifact.contentType,
        title: sourceArtifact.title,
        body: sourceArtifact.body,
        media: sourceArtifact.media,
        metadata: sourceArtifact.metadata,
      },
      inputs: input.inputs,
      callback_base_url: input.settings.callbackBaseUrl,
      callback_token: input.settings.webhookSecret,
    };

    try {
      const triggered = await this.workflowEngine.triggerWebhook(
        input.settings,
        webhookUrl,
        webhookPayload,
      );
      if (triggered.executionId) {
        childJob = childJob.attachExecutionId(triggered.executionId, this.clock.now());
        await this.jobRepo.update(childJob);
      }
    } catch (err) {
      if (err instanceof ExternalEngineError) {
        childJob = childJob.markFailed(err.message, null, this.clock.now());
        await this.jobRepo.update(childJob);
      } else {
        throw err;
      }
    }

    return childJob;
  }

  async syncJobStatus(jobId: string, settings: RuntimeSettings): Promise<JobDetailResult> {
    const job = await this.jobRepo.findById(jobId);
    if (!job) {
      throw new NotFoundError(`Job '${jobId}' not found`);
    }
    if (!job.n8nExecutionId) {
      return this.jobQueries.getJobDetail(jobId);
    }

    const execution = await this.workflowEngine.getExecution(settings, job.n8nExecutionId);
    const updatedJob = job.applyExternalExecutionStatus(execution.status, this.clock.now());
    if (updatedJob) {
      await this.jobRepo.update(updatedJob);
    }

    return this.jobQueries.getJobDetail(jobId);
  }
}

export interface IngestCheckpointInput {
  jobId: string;
  stepKey: string;
  stepName: string;
  resumeUrl: string;
  n8nExecutionId: string | null;
  artifact: Artifact;
  availableActions: DecisionAction[];
}

export interface SubmitDecisionInput {
  jobId: string;
  checkpointId: string;
  decision: Decision;
  settings: RuntimeSettings;
}

export class JobHitlUseCases {
  constructor(
    private readonly jobRepo: JobRepository,
    private readonly checkpointRepo: CheckpointRepository,
    private readonly workflowEngine: WorkflowEngineGateway,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
    private readonly jobQueries: JobQueryUseCases,
  ) {}

  async ingestCheckpointWebhook(input: IngestCheckpointInput): Promise<Checkpoint> {
    const job = await this.jobRepo.findById(input.jobId);
    if (!job) {
      throw new NotFoundError(`Job '${input.jobId}' not found`);
    }

    const now = this.clock.now();
    await this.checkpointRepo.expirePendingByJobId(job.id, now);
    const existingCount = await this.checkpointRepo.countByJobId(job.id);

    const checkpoint = new Checkpoint({
      id: this.idGen.nextId(),
      jobId: job.id,
      version: existingCount + 1,
      stepKey: input.stepKey,
      stepName: input.stepName,
      resumeUrl: input.resumeUrl,
      n8nExecutionId: input.n8nExecutionId ?? job.n8nExecutionId,
      status: 'pending',
      artifact: input.artifact,
      availableActions: input.availableActions,
      decision: null,
      createdAt: now,
      decidedAt: null,
    });
    await this.checkpointRepo.insert(checkpoint);

    const updatedJob = job.enterWaitingReview(checkpoint.id, input.n8nExecutionId, now);
    await this.jobRepo.update(updatedJob);

    return checkpoint;
  }

  async submitDecision(input: SubmitDecisionInput): Promise<JobDetailResult> {
    const checkpoint = await this.checkpointRepo.findByIdAndJobId(input.checkpointId, input.jobId);
    if (!checkpoint) {
      throw new NotFoundError(
        `Checkpoint '${input.checkpointId}' not found for job '${input.jobId}'`,
      );
    }

    // Validate domain invariants BEFORE making external network call
    checkpoint.validateDecision(input.decision.action);

    const resumePayload = {
      job_id: input.jobId,
      checkpoint_id: input.checkpointId,
      action: input.decision.action,
      feedback: input.decision.feedback,
      edited_artifact: input.decision.editedArtifact
        ? {
            content_type: input.decision.editedArtifact.contentType,
            title: input.decision.editedArtifact.title,
            body: input.decision.editedArtifact.body,
            media: input.decision.editedArtifact.media,
            metadata: input.decision.editedArtifact.metadata,
          }
        : null,
      extra_params: input.decision.extraParams,
    };

    let resumeWarning: string | null = null;
    try {
      await this.workflowEngine.resumeWaitNode(input.settings, checkpoint.resumeUrl, resumePayload);
    } catch (err) {
      if (err instanceof ExternalEngineError) {
        if (input.decision.action !== 'discard') {
          throw new ExternalEngineError(
            `n8n Wait 노드를 재개하지 못했습니다: ${err.message}`,
            err.statusCode,
          );
        }
        resumeWarning = `작업은 폐기되었으나 n8n Wait 노드 통지에 실패했습니다: ${err.message}`;
      } else {
        throw err;
      }
    }

    const now = this.clock.now();
    const decidedCheckpoint = checkpoint.applyDecision(input.decision, now);
    await this.checkpointRepo.update(decidedCheckpoint);

    const job = await this.jobRepo.findById(input.jobId);
    if (job) {
      const updatedJob = job.applyDecisionOutcome(input.decision.action, resumeWarning, now);
      await this.jobRepo.update(updatedJob);
    }

    return this.jobQueries.getJobDetail(input.jobId);
  }

  async completeFromWebhook(params: {
    jobId: string;
    n8nExecutionId: string | null;
    finalArtifact: Artifact;
  }): Promise<Job> {
    const job = await this.jobRepo.findById(params.jobId);
    if (!job) {
      throw new NotFoundError(`Job '${params.jobId}' not found`);
    }

    const completed = job.markCompleted(
      params.finalArtifact,
      params.n8nExecutionId,
      this.clock.now(),
    );
    await this.jobRepo.update(completed);
    return completed;
  }

  async failFromWebhook(params: {
    jobId: string;
    n8nExecutionId: string | null;
    errorMessage: string;
  }): Promise<Job> {
    const job = await this.jobRepo.findById(params.jobId);
    if (!job) {
      throw new NotFoundError(`Job '${params.jobId}' not found`);
    }

    const failed = job.markFailed(params.errorMessage, params.n8nExecutionId, this.clock.now());
    await this.jobRepo.update(failed);
    return failed;
  }
}
