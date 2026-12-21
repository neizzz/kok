import type { ScheduleGateway } from '../../application/ports/gateways.ts';
import type { Job } from '../../domain/entities/job.ts';
import type {
  Schedule,
  ScheduleCreateInput,
  ScheduleStatus,
} from '../../domain/entities/schedule.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpScheduleGateway implements ScheduleGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  listSchedules(params?: { status?: ScheduleStatus; blueprint_id?: string }): Promise<Schedule[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.blueprint_id) qs.set('blueprint_id', params.blueprint_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.http.request<Schedule[]>(`/api/schedules${suffix}`);
  }

  createSchedule(data: ScheduleCreateInput): Promise<Schedule> {
    return this.http.request<Schedule>('/api/schedules', {
      method: 'POST',
      body: data,
    });
  }

  pauseSchedule(id: string): Promise<Schedule> {
    return this.http.request<Schedule>(`/api/schedules/${id}/pause`, {
      method: 'POST',
    });
  }

  resumeSchedule(id: string): Promise<Schedule> {
    return this.http.request<Schedule>(`/api/schedules/${id}/resume`, {
      method: 'POST',
    });
  }

  deleteSchedule(id: string): Promise<void> {
    return this.http.request<void>(`/api/schedules/${id}`, {
      method: 'DELETE',
    });
  }

  runScheduleNow(id: string): Promise<Job> {
    return this.http.request<Job>(`/api/schedules/${id}/run-now`, {
      method: 'POST',
    });
  }
}
