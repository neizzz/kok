import type {
  CreateJobInput,
  JobGateway,
  TriggerFollowUpInput,
} from '../../application/ports/gateways.ts';
import type {
  DecisionPayload,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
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

  listJobs(params?: { status?: JobStatus; blueprint_id?: string }): Promise<Job[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.blueprint_id) qs.set('blueprint_id', params.blueprint_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.http.request<Job[]>(`/api/jobs${suffix}`);
  }

  createJob(data: CreateJobInput): Promise<Job> {
    return this.http.request<Job>('/api/jobs', { method: 'POST', body: data });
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

  triggerFollowUp(jobId: string, payload: TriggerFollowUpInput): Promise<Job> {
    return this.http.request<Job>(`/api/jobs/${jobId}/follow-up`, {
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
