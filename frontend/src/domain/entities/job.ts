import { buildCardPreview, type ArtifactPayload, type CardPreviewData } from './artifact.ts';
import {
  ALL_PROJECTS_KEY,
  UNASSIGNED_PROJECT_KEY,
  type Project,
} from './project.ts';

export type JobStatus =
  | 'queued'
  | 'running'
  | 'waiting_review'
  | 'completed'
  | 'discarded'
  | 'failed';

export const JOB_STATUSES: readonly JobStatus[] = [
  'queued',
  'running',
  'waiting_review',
  'completed',
  'discarded',
  'failed',
];

/** URL 등 외부에서 들어온 문자열이 유효한 상태 값인지 가린다. */
export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === 'string' && (JOB_STATUSES as readonly string[]).includes(value);
}

export type ExecutionMode = 'immediate' | 'nightly';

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
  project_id?: string | null;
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

export interface ProjectFilterTab {
  key: string;
  label: string;
  count: number;
  color: string | null;
  isUnassigned?: boolean;
}

export interface ProjectGroup {
  key: string;
  label: string;
  project: Project | null;
  color: string | null;
  items: EnrichedJobItem[];
}

export const INSTRUCTION_ROUTER_WEBHOOK_URL = '/webhook/kok-instruction-router';

export function buildInstructionInputs(
  instruction: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const trimmed = instruction.trim();
  if (!trimmed) {
    return { ...extra };
  }
  return {
    ...extra,
    instruction: trimmed,
  };
}

export function buildAutoRouteNextStepPayload(params: {
  instruction: string;
  saveBeforeRun: boolean;
  executionMode?: ExecutionMode;
}): {
  label: string;
  webhook_url: string;
  inputs: Record<string, unknown>;
  save_before_run: boolean;
  execution_mode?: ExecutionMode;
} {
  const trimmed = params.instruction.trim();
  const base = {
    label: '지침 자동 라우팅',
    webhook_url: INSTRUCTION_ROUTER_WEBHOOK_URL,
    inputs: buildInstructionInputs(trimmed, { routing_mode: 'auto' }),
    save_before_run: params.saveBeforeRun,
  };
  return params.executionMode ? { ...base, execution_mode: params.executionMode } : base;
}

export function shouldPollJob(status?: JobStatus): boolean {
  return status === 'running' || status === 'queued' || status === 'waiting_review';
}

/** 다음 단계 실행으로 파생된 작업이 아직 진행 중인지. 실행 버튼의 활성/비활성 상태를 결정하는 데 쓴다. */
export function hasActiveNextStepRun(job?: Pick<JobDetail, 'child_jobs'>): boolean {
  return Boolean(
    job?.child_jobs.some((child) => child.status === 'queued' || child.status === 'running'),
  );
}

/** 상세 화면 폴링: job 자체가 진행 중이거나 파생 작업이 진행 중이면 계속 폴링한다. */
export function shouldPollJobDetail(job?: JobDetail): boolean {
  return shouldPollJob(job?.status) || hasActiveNextStepRun(job);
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

/**
 * in-flight(판단 제출 후 서버 반영 대기 중)인 job은 목록에 남아 있어도 큐에서 제외한다.
 * 이 필터는 컴포넌트 로컬 state가 아니라 캐시/레지스트리 기반이라 화면 전환 후에도 유효하다.
 */
export function computeSwipeQueue(params: {
  waitingJobs: Job[];
  skippedIds: string[];
  inFlightJobIds: string[];
}): { visibleJobs: Job[]; validSkippedIds: string[] } {
  const waitingIdSet = new Set(params.waitingJobs.map((j) => j.id));
  const inFlightSet = new Set(params.inFlightJobIds);
  const validSkippedIds = params.skippedIds.filter(
    (id) => waitingIdSet.has(id) && !inFlightSet.has(id),
  );
  const skippedSet = new Set(validSkippedIds);

  const visibleJobs = params.waitingJobs.filter(
    (j) => !inFlightSet.has(j.id) && !skippedSet.has(j.id),
  );

  return { visibleJobs, validSkippedIds };
}

export function enrichJobsForList(jobs: Job[], maxBullets = 2): EnrichedJobItem[] {
  return jobs.map((job) => ({
    job,
    preview: buildCardPreview(job, job.final_artifact, maxBullets),
  }));
}

/** 숫자는 항상 '무엇의 몇 건'인지 라벨과 함께 표시한다. total이 shown과 다르면 필터 적용 상태로 안내. */
export function buildCountLabel(params: {
  label: string;
  shown: number;
  total?: number;
}): string {
  const base = `${params.label} ${params.shown}건`;
  return params.total !== undefined && params.total !== params.shown
    ? `${base} (전체 ${params.total}건 중)`
    : base;
}

/** 상태 필터('' = 전체)에 해당하는 서버 집계 건수. stats가 없으면 undefined. */
export function statusStatsCount(
  stats: JobStats | undefined,
  status: '' | JobStatus,
): number | undefined {
  if (!stats) return undefined;
  if (status === '') return stats.total;
  if (status === 'waiting_review') return stats.waiting_review;
  if (status === 'queued') return stats.queued;
  if (status === 'running') return stats.running;
  if (status === 'completed') return stats.completed;
  if (status === 'discarded') return stats.discarded;
  if (status === 'failed') return stats.failed;
  return undefined;
}

export function buildCategoryTabs(items: EnrichedJobItem[]): CategoryTab[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item.preview.category, (counts.get(item.preview.category) ?? 0) + 1);
  }
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  return [
    { key: 'ALL', label: '모든 유형', count: items.length },
    ...sorted.map(([cat, count]) => ({ key: cat, label: cat, count })),
  ];
}

export function buildProjectFilterTabs(
  items: EnrichedJobItem[],
  projects: Project[],
): ProjectFilterTab[] {
  const knownIds = new Set(projects.map((p) => p.id));
  const counts = new Map<string, number>();
  let unassignedCount = 0;

  for (const { job } of items) {
    if (job.project_id && knownIds.has(job.project_id)) {
      counts.set(job.project_id, (counts.get(job.project_id) ?? 0) + 1);
    } else {
      unassignedCount += 1;
    }
  }

  return [
    { key: ALL_PROJECTS_KEY, label: '모든 프로젝트', count: items.length, color: null },
    ...projects.map((project) => ({
      key: project.id,
      label: project.name,
      count: counts.get(project.id) ?? 0,
      color: project.color,
    })),
    {
      key: UNASSIGNED_PROJECT_KEY,
      label: '미분류',
      count: unassignedCount,
      color: null,
      isUnassigned: true,
    },
  ];
}

export function groupJobsByProject(
  items: EnrichedJobItem[],
  projects: Project[],
): ProjectGroup[] {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const grouped = new Map<string, EnrichedJobItem[]>();
  const unassigned: EnrichedJobItem[] = [];

  for (const item of items) {
    const pid = item.job.project_id;
    if (pid && projectMap.has(pid)) {
      const list = grouped.get(pid) ?? [];
      list.push(item);
      grouped.set(pid, list);
    } else {
      unassigned.push(item);
    }
  }

  const result: ProjectGroup[] = [];
  for (const project of projects) {
    const projectItems = grouped.get(project.id);
    if (projectItems && projectItems.length > 0) {
      result.push({
        key: project.id,
        label: project.name,
        project,
        color: project.color,
        items: projectItems,
      });
    }
  }

  if (unassigned.length > 0) {
    result.push({
      key: UNASSIGNED_PROJECT_KEY,
      label: '미분류',
      project: null,
      color: null,
      items: unassigned,
    });
  }

  return result;
}

export function filterAndSortJobs(params: {
  items: EnrichedJobItem[];
  category: string;
  projectFilter?: string;
  projects?: Project[];
  searchQuery: string;
  sortOrder: 'desc' | 'asc';
}): EnrichedJobItem[] {
  const projectMap = new Map((params.projects ?? []).map((p) => [p.id, p]));
  const projectFilter = params.projectFilter ?? ALL_PROJECTS_KEY;
  const q = params.searchQuery.trim().toLowerCase();

  const filtered = params.items.filter(({ job, preview }) => {
    const resolvedProject = job.project_id ? projectMap.get(job.project_id) : undefined;

    if (projectFilter === UNASSIGNED_PROJECT_KEY) {
      if (resolvedProject) return false;
    } else if (projectFilter !== ALL_PROJECTS_KEY) {
      if (job.project_id !== projectFilter) return false;
    }

    if (params.category !== 'ALL' && preview.category !== params.category) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      preview.title,
      preview.category,
      job.source_name,
      resolvedProject?.name ?? '미분류',
      ...preview.bullets,
    ]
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
