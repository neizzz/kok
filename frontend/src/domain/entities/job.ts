import { buildCardPreview, type ArtifactPayload, type CardPreviewData } from './artifact.ts';

export type JobStatus =
  | 'queued'
  | 'running'
  | 'waiting_review'
  | 'completed'
  | 'discarded'
  | 'failed';

export type DecisionAction = 'approve' | 'revise' | 'discard';
export type SwipeDecisionAction = Extract<DecisionAction, 'approve' | 'discard'>;
export type CheckpointStatus = 'pending' | 'approved' | 'revised' | 'discarded' | 'expired';

export interface NextStepAction {
  id: string;
  label: string;
  description: string;
  n8n_workflow_id?: string | null;
  webhook_url: string;
}

export interface DecisionPayload {
  action: DecisionAction;
  feedback: string;
  edited_artifact?: ArtifactPayload | null;
  extra_params?: Record<string, unknown>;
}

export interface Checkpoint {
  id: string;
  job_id: string;
  version: number;
  step_key: string;
  step_name: string;
  resume_url: string;
  n8n_execution_id?: string | null;
  status: CheckpointStatus;
  artifact: ArtifactPayload;
  available_actions: DecisionAction[];
  decision?: DecisionPayload | null;
  created_at: string;
  decided_at?: string | null;
}

export interface Job {
  id: string;
  source_name: string;
  n8n_workflow_id?: string | null;
  parent_job_id?: string | null;
  trigger_action_label?: string | null;
  title: string;
  status: JobStatus;
  inputs: Record<string, unknown>;
  next_steps: NextStepAction[];
  n8n_execution_id?: string | null;
  current_checkpoint_id?: string | null;
  final_artifact?: ArtifactPayload | null;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobDetail extends Job {
  checkpoints: Checkpoint[];
  child_jobs: Job[];
  n8n_execution_url?: string | null;
}

export interface TriggerNextStepsResult {
  parent: JobDetail;
  child_jobs: Job[];
}

export interface JobStats {
  total: number;
  queued: number;
  running: number;
  waiting_review: number;
  completed: number;
  discarded: number;
  failed: number;
}

export interface EnrichedJobItem {
  job: Job;
  preview: CardPreviewData;
}

export interface CategoryTab {
  key: string;
  label: string;
  count: number;
}

export function shouldPollJob(status?: JobStatus): boolean {
  return status === 'running' || status === 'queued' || status === 'waiting_review';
}

export function findPendingCheckpoint(job?: JobDetail): Checkpoint | undefined {
  return job?.checkpoints.find((c) => c.status === 'pending');
}

export function resolveSelectedCheckpoint(
  job: JobDetail,
  selectedCpId: string | null,
): Checkpoint | undefined {
  return job.checkpoints.find((c) => c.id === selectedCpId) ?? job.checkpoints[0];
}

export function resolveDisplayArtifact(params: {
  job: JobDetail;
  pendingCp?: Checkpoint;
  selectedCp?: Checkpoint;
  editedArtifact: ArtifactPayload | null;
}): ArtifactPayload | null {
  const { job, pendingCp, selectedCp, editedArtifact } = params;
  const isViewingPending = Boolean(pendingCp && selectedCp?.id === pendingCp.id);

  if (isViewingPending) {
    return editedArtifact ?? pendingCp!.artifact;
  }
  if (selectedCp) {
    return selectedCp.decision?.edited_artifact ?? selectedCp.artifact;
  }
  return job.final_artifact ?? null;
}

export function canExecuteAction(
  checkpoint: Checkpoint | undefined,
  action: DecisionAction,
): boolean {
  return Boolean(checkpoint && checkpoint.available_actions.includes(action));
}

export function computeSwipeQueue(params: {
  waitingJobs: Job[];
  skippedIds: string[];
  dismissedIds: string[];
}): { visibleJobs: Job[]; validSkippedIds: string[] } {
  const waitingIdSet = new Set(params.waitingJobs.map((j) => j.id));
  const dismissedSet = new Set(params.dismissedIds);
  const validSkippedIds = params.skippedIds.filter(
    (id) => waitingIdSet.has(id) && !dismissedSet.has(id),
  );
  const skippedSet = new Set(validSkippedIds);

  const visibleJobs = params.waitingJobs.filter(
    (j) => !dismissedSet.has(j.id) && !skippedSet.has(j.id),
  );

  return { visibleJobs, validSkippedIds };
}

export function enrichJobsForList(jobs: Job[], maxBullets = 2): EnrichedJobItem[] {
  return jobs.map((job) => ({
    job,
    preview: buildCardPreview(job, job.final_artifact, maxBullets),
  }));
}

export function buildCategoryTabs(items: EnrichedJobItem[]): CategoryTab[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item.preview.category, (counts.get(item.preview.category) ?? 0) + 1);
  }
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  return [
    { key: 'ALL', label: '전체', count: items.length },
    ...sorted.map(([cat, count]) => ({ key: cat, label: cat, count })),
  ];
}

export function filterAndSortJobs(params: {
  items: EnrichedJobItem[];
  category: string;
  searchQuery: string;
  sortOrder: 'desc' | 'asc';
}): EnrichedJobItem[] {
  const q = params.searchQuery.trim().toLowerCase();
  const filtered = params.items.filter(({ job, preview }) => {
    if (params.category !== 'ALL' && preview.category !== params.category) {
      return false;
    }
    if (!q) return true;
    const haystack = [preview.title, preview.category, job.source_name, ...preview.bullets]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return filtered.sort((a, b) => {
    const timeA = new Date(a.job.updated_at).getTime();
    const timeB = new Date(b.job.updated_at).getTime();
    return params.sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
  });
}
