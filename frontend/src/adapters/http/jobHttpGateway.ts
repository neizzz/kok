import type {
  BulkAssignProjectResult,
  JobGateway,
  TriggerNextStepsInput,
} from '../../application/ports/gateways.ts';
import type {
  DecisionPayload,
  Job,
  JobDetail,
  JobStats,
  JobStatus,
  TriggerNextStepsResult,
} from '../../domain/entities/job.ts';
import type { JobWorkflowProgress } from '../../domain/entities/workflowProgress.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpJobGateway implements JobGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  getJobStats(): Promise<JobStats> {
    return this.http.request<JobStats>('/api/jobs/stats');
  }

  listJobs(params?: { status?: JobStatus; projectId?: string }): Promise<Job[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.projectId) qs.set('project_id', params.projectId);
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

  deleteJob(jobId: string): Promise<void> {
    return this.http.request<void>(`/api/jobs/${jobId}`, { method: 'DELETE' });
  }

  triggerNextSteps(jobId: string, payload: TriggerNextStepsInput): Promise<TriggerNextStepsResult> {
    return this.http.request<TriggerNextStepsResult>(`/api/jobs/${jobId}/next-steps`, {
      method: 'POST',
      body: payload,
    });
  }

  assignJobProject(jobId: string, projectId: string | null): Promise<JobDetail> {
    return this.http.request<JobDetail>(`/api/jobs/${jobId}/project`, {
      method: 'PATCH',
      body: { project_id: projectId },
    });
  }

  bulkAssignProject(jobIds: string[], projectId: string | null): Promise<BulkAssignProjectResult> {
    return this.http.request<BulkAssignProjectResult>('/api/jobs/bulk-project', {
      method: 'POST',
      body: { job_ids: jobIds, project_id: projectId },
    });
  }

  syncJobStatus(jobId: string): Promise<JobDetail> {
    return this.http.request<JobDetail>(`/api/jobs/${jobId}/sync-status`, {
      method: 'POST',
    });
  }

  getJobWorkflowProgress(jobId: string): Promise<JobWorkflowProgress> {
    return this.http.request<JobWorkflowProgress>(`/api/jobs/${jobId}/workflow-progress`);
  }
}
