import type {
  DecisionPayload,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
  SwipeDecisionAction,
} from '../../domain/entities/job.ts';
import type { CreateJobInput, JobGateway, TriggerFollowUpInput } from '../ports/gateways.ts';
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

  listJobs(params?: { status?: JobStatus; blueprint_id?: string }): Promise<Job[]> {
    return this.jobGateway.listJobs(params);
  }

  getJobDetail(jobId: string): Promise<JobDetail> {
    return this.jobGateway.getJobDetail(jobId);
  }

  createJob(input: CreateJobInput): Promise<Job> {
    return this.jobGateway.createJob({
      blueprint_id: input.blueprint_id,
      title: input.title?.trim() || undefined,
      inputs: input.inputs,
    });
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

    if (params.action === 'approve') {
      this.notifier.success('저장됨 목록에 반영되었습니다.');
    } else {
      this.notifier.info('컨텐츠를 버렸습니다.');
    }

    return updated;
  }

  submitReviewDecision(params: {
    jobId: string;
    checkpointId: string;
    decision: DecisionPayload;
  }): Promise<JobDetail> {
    return this.jobGateway.submitDecision(params.jobId, params.checkpointId, params.decision);
  }

  triggerFollowUp(jobId: string, payload: TriggerFollowUpInput): Promise<Job> {
    return this.jobGateway.triggerFollowUp(jobId, payload);
  }

  syncJobStatus(jobId: string): Promise<JobDetail> {
    return this.jobGateway.syncJobStatus(jobId);
  }
}
