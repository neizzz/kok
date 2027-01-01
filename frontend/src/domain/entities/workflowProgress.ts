import type { JobStatus } from './job.ts';

export type WorkflowNodeStatus =
  | 'completed'
  | 'running'
  | 'waiting'
  | 'error'
  | 'pending'
  | 'skipped';

export type WorkflowNodeRole = 'trigger' | 'step' | 'branch' | 'error_handler';

export type WorkflowProgressDataAvailability =
  | 'live'
  | 'final'
  | 'no_progress_data'
  | 'workflow_only'
  | 'unavailable';

export interface WorkflowNodeProgress {
  id: string;
  name: string;
  type: string;
  kind_label: string;
  role: WorkflowNodeRole;
  status: WorkflowNodeStatus;
  inferred: boolean;
  disabled: boolean;
  order: number;
  depth: number;
  branch_label: string | null;
  start_time: string | null;
  execution_time_ms: number | null;
  runs_count: number;
  error_message: string | null;
}

export interface WorkflowProgressSummary {
  total_steps: number;
  completed_steps: number;
  running_steps: number;
  waiting_steps: number;
  error_steps: number;
  skipped_steps: number;
  pending_steps: number;
  progress_percent: number;
}

export interface JobWorkflowProgress {
  available: boolean;
  availability: WorkflowProgressDataAvailability;
  reason: string | null;
  workflow_id: string | null;
  workflow_name: string | null;
  execution_id: string | null;
  execution_status: string | null;
  execution_url: string | null;
  workflow_url: string | null;
  started_at: string | null;
  stopped_at: string | null;
  last_node_executed: string | null;
  current_nodes: string[];
  save_execution_progress_enabled: boolean | null;
  summary: WorkflowProgressSummary;
  nodes: WorkflowNodeProgress[];
  error_handler_nodes: WorkflowNodeProgress[];
}

export function shouldDefaultExpandWorkflowProgress(status: JobStatus): boolean {
  return status === 'running' || status === 'failed' || status === 'queued';
}

export function shouldPollWorkflowProgress(
  jobStatus?: JobStatus,
  progress?: JobWorkflowProgress,
): boolean {
  if (jobStatus === 'running' || jobStatus === 'queued') {
    return true;
  }
  const execStatus = progress?.execution_status?.toLowerCase();
  return execStatus === 'running' || execStatus === 'waiting' || execStatus === 'new';
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return '';
  }
  if (ms < 1000) {
    return `${Math.round(ms)}ms`;
  }
  const totalSec = ms / 1000;
  if (totalSec < 60) {
    return `${totalSec.toFixed(totalSec < 10 ? 1 : 0)}s`;
  }
  const minutes = Math.floor(totalSec / 60);
  const seconds = Math.round(totalSec % 60);
  if (minutes < 60) {
    return seconds > 0 ? `${minutes}분 ${seconds}초` : `${minutes}분`;
  }
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return remMin > 0 ? `${hours}시간 ${remMin}분` : `${hours}시간`;
}

export function formatElapsedSince(
  isoTimestamp: string | null | undefined,
  nowMs: number,
): string {
  if (!isoTimestamp) return '';
  const startMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(startMs)) return '';
  const elapsedMs = Math.max(0, nowMs - startMs);
  return formatDurationMs(elapsedMs);
}
