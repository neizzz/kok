import type { JobGateway, TriggerNextStepsInput } from '../../application/ports/gateways.ts';
import type {
  DecisionPayload,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
  TriggerNextStepsResult,
} from '../../domain/entities/job.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpJobGateway implements JobGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  getJobStats(): Promise<JobStats> {
    return this.http.request<JobStats>('/api/jobs/stats');
  }

  listJobs(params?: { status?: JobStatus }): Promise<Job[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.http.request<Job[]>(`/api/jobs${suffix}`);
  }

  getJobDetail(id: string): Promise<JobDetail> {
    return this.http.request<JobDetail>(`/api/jobs/${id}`);
  }

  submitDecision(
    jobId: string,
    checkpointId: string,
    decision: DecisionPayload,
  ): Promise<JobDetail> {
    return this.http.request<JobDetail>(
      `/api/jobs/${jobId}/checkpoints/${checkpointId}/decision`,
      { method: 'POST', body: decision },
    );
  }

  discardJob(jobId: string): Promise<JobDetail> {
    return this.http.request<JobDetail>(`/api/jobs/${jobId}/discard`, {
      method: 'POST',
    });
  }

  triggerNextSteps(jobId: string, payload: TriggerNextStepsInput): Promise<TriggerNextStepsResult> {
    return this.http.request<TriggerNextStepsResult>(`/api/jobs/${jobId}/next-steps`, {
      method: 'POST',
      body: payload,
    });
  }

  syncJobStatus(jobId: string): Promise<JobDetail> {
    return this.http.request<JobDetail>(`/api/jobs/${jobId}/sync-status`, {
      method: 'POST',
    });
  }
}
