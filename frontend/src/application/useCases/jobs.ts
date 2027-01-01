import type {
  DecisionPayload,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
  SwipeDecisionAction,
  TriggerNextStepsResult,
} from '../../domain/entities/job.ts';
import type { JobWorkflowProgress } from '../../domain/entities/workflowProgress.ts';
import type {
  BulkAssignProjectResult,
  JobGateway,
  TriggerNextStepsInput,
} from '../ports/gateways.ts';
import type { NotifierPort } from '../ports/notifier.ts';

export class JobUseCases {
  private readonly jobGateway: JobGateway;
  private readonly notifier: NotifierPort;

  constructor(jobGateway: JobGateway, notifier: NotifierPort) {
    this.jobGateway = jobGateway;
    this.notifier = notifier;
  }

  getStats(): Promise<JobStats> {
    return this.jobGateway.getJobStats();
  }

  listJobs(params?: { status?: JobStatus; projectId?: string }): Promise<Job[]> {
    return this.jobGateway.listJobs(params);
  }

  getJobDetail(jobId: string): Promise<JobDetail> {
    return this.jobGateway.getJobDetail(jobId);
  }

  async submitSwipeDecision(params: {
    jobId: string;
    checkpointId: string;
    action: SwipeDecisionAction;
  }): Promise<JobDetail> {
    const updated = await this.jobGateway.submitDecision(params.jobId, params.checkpointId, {
      action: params.action,
      feedback: '',
      edited_artifact: null,
    });

    return updated;
  }

  async submitReviewDecision(params: {
    jobId: string;
    checkpointId: string;
    decision: DecisionPayload;
  }): Promise<JobDetail> {
    const updated = await this.jobGateway.submitDecision(
      params.jobId,
      params.checkpointId,
      params.decision,
    );

    if (params.decision.action === 'revise') {
      this.notifier.info('수정 요청을 전송했습니다.');
    }

    return updated;
  }

  async discardJob(jobId: string): Promise<JobDetail> {
    const updated = await this.jobGateway.discardJob(jobId);
    return updated;
  }

  async deleteJob(jobId: string): Promise<void> {
    await this.jobGateway.deleteJob(jobId);
    this.notifier.success('영구 삭제했습니다.');
  }

  async triggerNextSteps(
    jobId: string,
    payload: TriggerNextStepsInput,
  ): Promise<TriggerNextStepsResult> {
    const res = await this.jobGateway.triggerNextSteps(jobId, payload);
    const count = res.child_jobs.length;
    const isNightly = payload.execution_mode === 'nightly';
    if (count === 1) {
      const label = res.child_jobs[0]?.trigger_action_label ?? '다음 단계';
      this.notifier.success(
        isNightly
          ? `'${label}' 작업을 새벽작업(01:00)으로 예약했습니다.`
          : `'${label}' 단계를 실행했습니다.`,
      );
    } else if (count > 1) {
      this.notifier.success(
        isNightly
          ? `선택한 작업 ${count}건을 새벽작업(01:00)으로 예약했습니다.`
          : `선택한 다음 단계 ${count}건을 실행했습니다.`,
      );
    }
    return res;
  }

  async assignProject(
    jobId: string,
    projectId: string | null,
    projectName?: string,
  ): Promise<JobDetail> {
    const updated = await this.jobGateway.assignJobProject(jobId, projectId);
    if (projectId === null) {
      this.notifier.info('컨텐츠의 프로젝트 지정을 해제했습니다.');
    } else if (projectName) {
      this.notifier.success(`'${projectName}' 프로젝트로 이동했습니다.`);
    } else {
      this.notifier.success('프로젝트를 지정했습니다.');
    }
    return updated;
  }

  async bulkAssignProject(
    jobIds: string[],
    projectId: string | null,
    projectName?: string,
  ): Promise<BulkAssignProjectResult> {
    const res = await this.jobGateway.bulkAssignProject(jobIds, projectId);
    if (projectId === null) {
      this.notifier.info(`${res.updated_count}건의 프로젝트 지정을 해제했습니다.`);
    } else if (projectName) {
      this.notifier.success(`${res.updated_count}건을 '${projectName}' 프로젝트로 이동했습니다.`);
    } else {
      this.notifier.success(`${res.updated_count}건의 프로젝트를 변경했습니다.`);
    }
    return res;
  }

  syncJobStatus(jobId: string): Promise<JobDetail> {
    return this.jobGateway.syncJobStatus(jobId);
  }

  getJobWorkflowProgress(jobId: string): Promise<JobWorkflowProgress> {
    return this.jobGateway.getJobWorkflowProgress(jobId);
  }
}
