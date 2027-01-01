import type { Artifact } from '../../domain/entities/artifact.js';
import {
  Checkpoint,
  type Decision,
  type DecisionAction,
} from '../../domain/entities/checkpoint.js';
import {
  inferJobTitle,
  Job,
  type ExecutionMode,
  type JobStats,
  type JobStatus,
  type NextStepAction,
} from '../../domain/entities/job.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';
import {
  buildWorkflowProgress,
  createUnavailableWorkflowProgress,
  normalizeWebhookPath,
  type ExternalExecutionDetail,
  type JobWorkflowProgress,
} from '../../domain/entities/workflowProgress.js';
import {
  ConflictError,
  ExternalEngineError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors.js';
import type { CheckpointRepository, JobRepository, ProjectRepository } from '../ports/repositories.js';
import type { Clock, IdGenerator } from '../ports/system.js';
import type { WorkflowEngineGateway } from '../ports/workflowEngine.js';
import type { ProjectUseCases } from './projects.js';

export interface JobDetailResult {
  job: Job;
  checkpoints: Checkpoint[];
  childJobs: Job[];
}

export class JobQueryUseCases {
  constructor(
    private readonly jobRepo: JobRepository,
    private readonly checkpointRepo: CheckpointRepository,
  ) {}

  async listJobs(params: {
    status?: JobStatus;
    projectId?: string;
    unassignedOnly?: boolean;
    limit?: number;
  }): Promise<Job[]> {
    return this.jobRepo.list({
      status: params.status,
      projectId: params.projectId,
      unassignedOnly: params.unassignedOnly,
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

    const [checkpoints, childJobs] = await Promise.all([
      this.checkpointRepo.findByJobId(jobId, 100),
      this.jobRepo.findByParentJobId(jobId, 50),
    ]);

    return { job, checkpoints, childJobs };
  }
}

export interface TriggerNextStepsInput {
  parentJobId: string;
  actionIds?: string[];
  actionId?: string | null;
  label?: string | null;
  webhookUrl?: string | null;
  inputs: Record<string, unknown>;
  editedArtifact?: Artifact | null;
  saveBeforeRun?: boolean;
  executionMode?: ExecutionMode;
  settings: RuntimeSettings;
}

export interface ClaimedBatchJob {
  id: string;
  title: string;
  actionId: string | null;
  actionLabel: string;
  webhookUrl: string;
  n8nWorkflowId: string | null;
  scheduledAt: string | null;
  payload: Record<string, unknown>;
}

export interface TriggerNextStepsResult {
  parent: JobDetailResult;
  childJobs: Job[];
}

export class JobExecutionUseCases {
  constructor(
    private readonly jobRepo: JobRepository,
    private readonly checkpointRepo: CheckpointRepository,
    private readonly projectRepo: ProjectRepository,
    private readonly workflowEngine: WorkflowEngineGateway,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
    private readonly jobQueries: JobQueryUseCases,
    private readonly jobHitl: JobHitlUseCases,
  ) {}

  async triggerNextSteps(input: TriggerNextStepsInput): Promise<TriggerNextStepsResult> {
    let parent = await this.jobRepo.findById(input.parentJobId);
    if (!parent) {
      throw new NotFoundError(`Parent job '${input.parentJobId}' not found`);
    }

    const targets: Array<{
      actionId: string | null;
      label: string;
      webhookUrl: string;
      n8nWorkflowId: string | null;
    }> = [];

    const requestedIds = Array.from(
      new Set([
        ...(input.actionIds ?? []).filter(Boolean),
        ...(input.actionId ? [input.actionId] : []),
      ]),
    );

    for (const actionId of requestedIds) {
      const matched = parent.findNextStep(actionId);
      targets.push({
        actionId: matched.id,
        label: requestedIds.length === 1 && input.label ? input.label : matched.label,
        webhookUrl: matched.webhookUrl,
        n8nWorkflowId: matched.n8nWorkflowId,
      });
    }

    if (targets.length === 0 && input.webhookUrl?.trim()) {
      targets.push({
        actionId: null,
        label: input.label?.trim() || '다음 단계',
        webhookUrl: input.webhookUrl.trim(),
        n8nWorkflowId: null,
      });
    }

    if (targets.length === 0) {
      throw new ValidationError('실행할 다음 단계를 하나 이상 선택하거나 Webhook URL을 입력하세요.');
    }

    if (input.saveBeforeRun !== false && parent.status === 'waiting_review') {
      const latestCp = await this.checkpointRepo.findLatestByJobId(parent.id);
      if (latestCp && latestCp.status === 'pending') {
        await this.jobHitl.submitDecision({
          jobId: parent.id,
          checkpointId: latestCp.id,
          decision: {
            action: 'approve',
            feedback: '',
            editedArtifact: input.editedArtifact ?? null,
            extraParams: {
              triggered_next_step_ids: targets.map((t) => t.actionId).filter(Boolean),
            },
          },
          settings: input.settings,
        });
        parent = (await this.jobRepo.findById(parent.id)) ?? parent;
      }
    }

    const latestCheckpoint = parent.finalArtifact
      ? null
      : await this.checkpointRepo.findLatestByJobId(parent.id);
    const sourceArtifact = input.editedArtifact ?? parent.resolveSourceArtifact(latestCheckpoint);

    const executionMode: ExecutionMode = input.executionMode === 'nightly' ? 'nightly' : 'immediate';
    const childJobs: Job[] = [];

    for (const target of targets) {
      const now = this.clock.now();
      const childId = this.idGen.nextId();
      const childTitle = `[${target.label}] ${parent.title}`;
      const serializedParentArtifact = {
        content_type: sourceArtifact.contentType,
        title: sourceArtifact.title,
        body: sourceArtifact.body,
        media: sourceArtifact.media,
        metadata: sourceArtifact.metadata,
      };

      if (executionMode === 'nightly') {
        const queuedJob = Job.queue({
          id: childId,
          projectId: parent.projectId,
          sourceName: parent.sourceName,
          n8nWorkflowId: target.n8nWorkflowId,
          parentJobId: parent.id,
          triggerActionLabel: target.label,
          title: childTitle,
          inputs: {
            ...input.inputs,
            execution_mode: 'nightly',
            _scheduled_dispatch: {
              webhook_url: target.webhookUrl,
              action_id: target.actionId,
              action_label: target.label,
              n8n_workflow_id: target.n8nWorkflowId,
              parent_artifact: serializedParentArtifact,
              scheduled_at: now.toISOString(),
            },
          },
          now,
        });
        await this.jobRepo.insert(queuedJob);
        childJobs.push(queuedJob);
        continue;
      }

      let childJob = Job.start({
        id: childId,
        projectId: parent.projectId,
        sourceName: parent.sourceName,
        n8nWorkflowId: target.n8nWorkflowId,
        parentJobId: parent.id,
        triggerActionLabel: target.label,
        title: childTitle,
        inputs: {
          ...input.inputs,
          execution_mode: 'immediate',
          _trigger_webhook_url: target.webhookUrl,
        },
        now,
      });
      await this.jobRepo.insert(childJob);

      const webhookPayload = {
        job_id: childId,
        parent_job_id: parent.id,
        project_id: parent.projectId,
        action_id: target.actionId,
        action_label: target.label,
        parent_artifact: serializedParentArtifact,
        inputs: input.inputs,
        callback_base_url: input.settings.callbackBaseUrl,
        callback_token: input.settings.webhookSecret,
      };

      try {
        const triggered = await this.workflowEngine.triggerWebhook(
          input.settings,
          target.webhookUrl,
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

      childJobs.push(childJob);
    }

    const parentDetail = await this.jobQueries.getJobDetail(parent.id);
    return { parent: parentDetail, childJobs };
  }

  async claimNextQueuedForBatch(settings: RuntimeSettings): Promise<ClaimedBatchJob | null> {
    const claimed = await this.jobRepo.claimNextQueued(this.clock.now());
    if (!claimed) {
      return null;
    }

    const rawInputs = { ...claimed.inputs };
    const dispatch = (rawInputs._scheduled_dispatch ?? {}) as Record<string, unknown>;
    delete rawInputs._scheduled_dispatch;

    const webhookUrl = String(dispatch.webhook_url ?? '').trim();
    const actionId = typeof dispatch.action_id === 'string' ? dispatch.action_id : null;
    const actionLabel =
      typeof dispatch.action_label === 'string' && dispatch.action_label.trim()
        ? dispatch.action_label
        : (claimed.triggerActionLabel ?? '새벽 예약 작업');
    const n8nWorkflowId =
      typeof dispatch.n8n_workflow_id === 'string'
        ? dispatch.n8n_workflow_id
        : claimed.n8nWorkflowId;
    const scheduledAt = typeof dispatch.scheduled_at === 'string' ? dispatch.scheduled_at : null;
    const parentArtifact =
      dispatch.parent_artifact && typeof dispatch.parent_artifact === 'object'
        ? dispatch.parent_artifact
        : null;

    return {
      id: claimed.id,
      title: claimed.title,
      actionId,
      actionLabel,
      webhookUrl,
      n8nWorkflowId,
      scheduledAt,
      payload: {
        job_id: claimed.id,
        parent_job_id: claimed.parentJobId,
        project_id: claimed.projectId,
        action_id: actionId,
        action_label: actionLabel,
        parent_artifact: parentArtifact,
        inputs: {
          ...rawInputs,
          _sync_execute: true,
        },
        callback_base_url: settings.callbackBaseUrl,
        callback_token: settings.webhookSecret,
      },
    };
  }

  async discardJob(jobId: string, settings: RuntimeSettings): Promise<JobDetailResult> {
    const job = await this.jobRepo.findById(jobId);
    if (!job) {
      throw new NotFoundError(`Job '${jobId}' not found`);
    }

    if (job.status === 'waiting_review') {
      const latestCp = await this.checkpointRepo.findLatestByJobId(job.id);
      if (latestCp && latestCp.status === 'pending') {
        return this.jobHitl.submitDecision({
          jobId: job.id,
          checkpointId: latestCp.id,
          decision: {
            action: 'discard',
            feedback: '',
            editedArtifact: null,
            extraParams: {},
          },
          settings,
        });
      }
    }

    const now = this.clock.now();
    await this.checkpointRepo.expirePendingByJobId(job.id, now);
    const discarded = job.markDiscarded(now);
    await this.jobRepo.update(discarded);
    return this.jobQueries.getJobDetail(job.id);
  }

  async deleteJob(jobId: string): Promise<void> {
    const job = await this.jobRepo.findById(jobId);
    if (!job) {
      throw new NotFoundError(`Job '${jobId}' not found`);
    }
    if (job.status !== 'discarded') {
      throw new ConflictError('폐기된 항목만 영구 삭제할 수 있습니다.');
    }
    await this.checkpointRepo.deleteByJobId(job.id);
    await this.jobRepo.deleteById(job.id);
  }

  async assignJobProject(jobId: string, projectId: string | null): Promise<JobDetailResult> {
    const job = await this.jobRepo.findById(jobId);
    if (!job) {
      throw new NotFoundError(`Job '${jobId}' not found`);
    }

    if (projectId !== null) {
      const project = await this.projectRepo.findById(projectId);
      if (!project) {
        throw new NotFoundError(`Project '${projectId}' not found`);
      }
    }

    const updated = job.assignProject(projectId, this.clock.now());
    await this.jobRepo.update(updated);
    return this.jobQueries.getJobDetail(jobId);
  }

  async assignJobsProjectBulk(
    jobIds: string[],
    projectId: string | null,
  ): Promise<{ updatedCount: number; projectId: string | null }> {
    const uniqueIds = Array.from(new Set(jobIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      throw new ValidationError('프로젝트를 지정할 컨텐츠를 하나 이상 선택하세요.');
    }

    if (projectId !== null) {
      const project = await this.projectRepo.findById(projectId);
      if (!project) {
        throw new NotFoundError(`Project '${projectId}' not found`);
      }
    }

    const updatedCount = await this.jobRepo.assignProjectBulk(
      uniqueIds,
      projectId,
      this.clock.now(),
    );
    return { updatedCount, projectId };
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

  async getJobWorkflowProgress(
    jobId: string,
    settings: RuntimeSettings,
  ): Promise<JobWorkflowProgress> {
    const job = await this.jobRepo.findById(jobId);
    if (!job) {
      throw new NotFoundError(`Job '${jobId}' not found`);
    }

    if (!settings.n8nBaseUrl.trim()) {
      return createUnavailableWorkflowProgress('n8n 연동 설정이 구성되어 있지 않습니다.', {
        workflowId: job.n8nWorkflowId,
        executionId: job.n8nExecutionId,
        n8nPublicUrl: settings.n8nPublicUrl,
      });
    }

    try {
      let resolvedWorkflowId = job.n8nWorkflowId;
      let execution: ExternalExecutionDetail | null = null;

      const triggerWebhookUrl = job.getTriggerWebhookUrl();
      if (!resolvedWorkflowId && triggerWebhookUrl) {
        resolvedWorkflowId = await this.resolveWorkflowIdByWebhookUrl(settings, triggerWebhookUrl);
      }

      if (job.n8nExecutionId) {
        try {
          execution = await this.workflowEngine.getExecutionDetail(settings, job.n8nExecutionId);
          if (execution.workflowId) {
            resolvedWorkflowId = execution.workflowId;
          }
        } catch (err) {
          if (!(err instanceof ExternalEngineError)) {
            throw err;
          }
          execution = null;
        }
      }

      // 지침 자동 라우터가 타깃 워크플로를 webhook으로 호출한 뒤 자체 성공 종료한 경우,
      // 동일 job_id로 실행 중인 후속 타깃 워크플로 실행으로 자동 추적한다.
      const shouldSearchDownstream =
        job.status === 'running' &&
        (!execution || execution.status.toLowerCase() === 'success');

      if (shouldSearchDownstream) {
        const discovered = await this.discoverExecutionForJob({
          job,
          settings,
          workflowIdHint: resolvedWorkflowId,
          excludeExecutionId: execution?.status.toLowerCase() === 'success' ? execution.id : null,
        });
        if (discovered) {
          execution = discovered;
          if (discovered.workflowId) {
            resolvedWorkflowId = discovered.workflowId;
          }
        }
      }

      // 발견된 workflowId / executionId가 기존 Job과 다르면 영속 반영(backfill)
      const attached = job.attachWorkflowContext(
        {
          n8nWorkflowId: resolvedWorkflowId,
          n8nExecutionId: execution?.id ?? job.n8nExecutionId,
        },
        this.clock.now(),
      );
      if (attached !== job) {
        await this.jobRepo.update(attached);
      }

      if (!resolvedWorkflowId) {
        const reason =
          job.status === 'queued'
            ? '예약된 작업에 연결된 n8n 워크플로를 찾지 못했습니다.'
            : '연결된 n8n 워크플로 정보를 아직 찾지 못했습니다.';
        return createUnavailableWorkflowProgress(reason, {
          workflowId: null,
          executionId: execution?.id ?? job.n8nExecutionId,
          executionStatus: execution?.status ?? null,
          n8nPublicUrl: settings.n8nPublicUrl,
        });
      }

      const workflow = await this.workflowEngine.getWorkflow(settings, resolvedWorkflowId);
      return buildWorkflowProgress({
        workflow,
        execution,
        n8nPublicUrl: settings.n8nPublicUrl,
      });
    } catch (err) {
      if (err instanceof ExternalEngineError) {
        return createUnavailableWorkflowProgress(
          `n8n API에서 워크플로 진행 정보를 불러오지 못했습니다: ${err.message}`,
          {
            workflowId: job.n8nWorkflowId,
            executionId: job.n8nExecutionId,
            n8nPublicUrl: settings.n8nPublicUrl,
          },
        );
      }
      throw err;
    }
  }

  private async resolveWorkflowIdByWebhookUrl(
    settings: RuntimeSettings,
    webhookUrl: string,
  ): Promise<string | null> {
    const normalizedPath = normalizeWebhookPath(webhookUrl);
    if (!normalizedPath) return null;

    try {
      const workflows = await this.workflowEngine.listWorkflows(settings);
      const exactActive = workflows.find(
        (wf) => wf.active && wf.webhookPaths.includes(normalizedPath),
      );
      if (exactActive) return exactActive.id;

      const exactAny = workflows.find((wf) => wf.webhookPaths.includes(normalizedPath));
      return exactAny?.id ?? null;
    } catch {
      return null;
    }
  }

  private async discoverExecutionForJob(params: {
    job: Job;
    settings: RuntimeSettings;
    workflowIdHint: string | null;
    excludeExecutionId: string | null;
  }): Promise<ExternalExecutionDetail | null> {
    const { job, settings, workflowIdHint, excludeExecutionId } = params;
    const candidates: ExternalExecutionDetail[] = [];
    const seen = new Set<string>();

    const collect = (items: ExternalExecutionDetail[]) => {
      for (const item of items) {
        if (!item.id || seen.has(item.id)) continue;
        if (excludeExecutionId && item.id === excludeExecutionId) continue;
        seen.add(item.id);
        candidates.push(item);
      }
    };

    try {
      const running = await this.workflowEngine.listExecutions(settings, {
        status: 'running',
        includeData: true,
        limit: 15,
      });
      collect(running);
    } catch {
      // 실행 중 목록 조회 실패 시 아래 워크플로별 조회로 폴백
    }

    if (workflowIdHint) {
      const hasJobMatch = candidates.some((c) => c.triggerJobId === job.id);
      if (!hasJobMatch) {
        try {
          const recentForWf = await this.workflowEngine.listExecutions(settings, {
            workflowId: workflowIdHint,
            includeData: true,
            limit: 10,
          });
          collect(recentForWf);
        } catch {
          // 무시
        }
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    const sortNewestFirst = (a: ExternalExecutionDetail, b: ExternalExecutionDetail): number => {
      const aRunning = a.status.toLowerCase() === 'running' ? 0 : 1;
      const bRunning = b.status.toLowerCase() === 'running' ? 0 : 1;
      if (aRunning !== bRunning) return aRunning - bRunning;
      const ta = a.startedAt ? Date.parse(a.startedAt) : 0;
      const tb = b.startedAt ? Date.parse(b.startedAt) : 0;
      return tb - ta;
    };

    // 1순위: 트리거 payload의 job_id 정확 매칭
    const byJobId = candidates
      .filter((c) => c.triggerJobId === job.id)
      .sort(sortNewestFirst);
    if (byJobId[0]) {
      return byJobId[0];
    }

    // 2순위: saveExecutionProgress 미활성 등으로 triggerJobId가 없는 경우,
    // 동일 workflowId의 running 실행 중 job 생성 시각과 근접한 실행 매칭
    if (workflowIdHint) {
      const jobCreatedMs = job.createdAt.getTime();
      const byWorkflowAndTime = candidates
        .filter((c) => {
          if (c.workflowId !== workflowIdHint) return false;
          if (c.status.toLowerCase() !== 'running') return false;
          if (!c.startedAt) return true;
          const startedMs = Date.parse(c.startedAt);
          if (!Number.isFinite(startedMs)) return true;
          const diffMs = startedMs - jobCreatedMs;
          return diffMs >= -10_000 && diffMs <= 120_000;
        })
        .sort((a, b) => {
          const da = a.startedAt ? Math.abs(Date.parse(a.startedAt) - jobCreatedMs) : Infinity;
          const db = b.startedAt ? Math.abs(Date.parse(b.startedAt) - jobCreatedMs) : Infinity;
          return da - db;
        });

      if (byWorkflowAndTime[0]) {
        return byWorkflowAndTime[0];
      }
    }

    return null;
  }
}

export interface IngestCheckpointInput {
  jobId?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  title?: string | null;
  sourceName?: string | null;
  n8nWorkflowId?: string | null;
  inputs?: Record<string, unknown>;
  stepKey: string;
  stepName: string;
  resumeUrl: string;
  n8nExecutionId: string | null;
  artifact: Artifact;
  availableActions: DecisionAction[];
  nextSteps: NextStepAction[];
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
    private readonly projects: ProjectUseCases,
    private readonly workflowEngine: WorkflowEngineGateway,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
    private readonly jobQueries: JobQueryUseCases,
  ) {}

  async ingestCheckpointWebhook(input: IngestCheckpointInput): Promise<Checkpoint> {
    const now = this.clock.now();
    const resolvedProject = await this.projects.resolveOrCreateProject({
      projectId: input.projectId,
      projectName: input.projectName,
    });
    let job = input.jobId ? await this.jobRepo.findById(input.jobId) : null;

    if (!job) {
      const jobId = input.jobId?.trim() || this.idGen.nextId();
      const sourceName = input.sourceName?.trim() || 'n8n';
      const title = inferJobTitle({
        explicitTitle: input.title,
        artifactTitle: input.artifact.title,
        inputs: input.inputs,
        sourceName,
        jobId,
      });

      job = Job.start({
        id: jobId,
        projectId: resolvedProject?.id ?? null,
        sourceName,
        n8nWorkflowId: input.n8nWorkflowId ?? null,
        title,
        inputs: input.inputs ?? {},
        nextSteps: input.nextSteps,
        n8nExecutionId: input.n8nExecutionId,
        now,
      });
      await this.jobRepo.insert(job);
    } else if (resolvedProject && job.projectId !== resolvedProject.id) {
      job = job.assignProject(resolvedProject.id, now);
    }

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

    const updatedJob = job.enterWaitingReview(
      checkpoint.id,
      input.n8nExecutionId,
      now,
      input.nextSteps,
    );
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

    checkpoint.validateDecision(input.decision.action);

    let resumeWarning: string | null = null;
    const hasResumeUrl = Boolean(checkpoint.resumeUrl.trim());

    if (hasResumeUrl) {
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

      try {
        await this.workflowEngine.resumeWaitNode(
          input.settings,
          checkpoint.resumeUrl,
          resumePayload,
        );
      } catch (err) {
        if (err instanceof ExternalEngineError) {
          if (input.decision.action !== 'discard') {
            throw new ExternalEngineError(
              `n8n Wait 노드를 재개하지 못했습니다: ${err.message}`,
              err.statusCode,
            );
          }
          resumeWarning = `컨텐츠는 폐기되었으나 n8n Wait 노드 통지에 실패했습니다: ${err.message}`;
        } else {
          throw err;
        }
      }
    }

    const now = this.clock.now();
    const decidedCheckpoint = checkpoint.applyDecision(input.decision, now);
    await this.checkpointRepo.update(decidedCheckpoint);

    const job = await this.jobRepo.findById(input.jobId);
    if (job) {
      const completedArtifact =
        !hasResumeUrl && input.decision.action === 'approve'
          ? decidedCheckpoint.resolveEffectiveArtifact()
          : null;
      const updatedJob = job.applyDecisionOutcome(
        input.decision.action,
        resumeWarning,
        now,
        completedArtifact,
      );
      await this.jobRepo.update(updatedJob);
    }

    return this.jobQueries.getJobDetail(input.jobId);
  }

  async completeFromWebhook(params: {
    jobId?: string | null;
    projectId?: string | null;
    projectName?: string | null;
    title?: string | null;
    sourceName?: string | null;
    n8nWorkflowId?: string | null;
    n8nExecutionId: string | null;
    finalArtifact: Artifact;
    nextSteps: NextStepAction[];
  }): Promise<Job> {
    const now = this.clock.now();
    const resolvedProject = await this.projects.resolveOrCreateProject({
      projectId: params.projectId,
      projectName: params.projectName,
    });
    let job = params.jobId ? await this.jobRepo.findById(params.jobId) : null;

    if (!job) {
      const jobId = params.jobId?.trim() || this.idGen.nextId();
      const sourceName = params.sourceName?.trim() || 'n8n';
      const title = inferJobTitle({
        explicitTitle: params.title,
        artifactTitle: params.finalArtifact.title,
        sourceName,
        jobId,
      });

      job = Job.start({
        id: jobId,
        projectId: resolvedProject?.id ?? null,
        sourceName,
        n8nWorkflowId: params.n8nWorkflowId ?? null,
        title,
        inputs: {},
        nextSteps: params.nextSteps,
        n8nExecutionId: params.n8nExecutionId,
        now,
      });
      await this.jobRepo.insert(job);
    } else if (resolvedProject && job.projectId !== resolvedProject.id) {
      job = job.assignProject(resolvedProject.id, now);
    }

    const completed = job.markCompleted(
      params.finalArtifact,
      params.n8nExecutionId,
      now,
      params.nextSteps,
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
