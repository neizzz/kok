import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  FolderPlus,
  GitBranch,
  Play,
} from 'lucide-react';
import { formatRelativeTime, formatSavedDateLabel } from '../../domain/entities/artifact.ts';
import {
  buildCategoryTabs,
  buildCountLabel,
  buildProjectFilterTabs,
  enrichJobsForList,
  filterAndSortJobs,
  groupJobsByProject,
  statusStatsCount,
  type EnrichedJobItem,
  type JobStatus,
} from '../../domain/entities/job.ts';
import {
  ALL_PROJECTS_KEY,
  getProjectColorOption,
  UNASSIGNED_PROJECT_KEY,
  type Project,
} from '../../domain/entities/project.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { ProjectManagerModal } from '../components/ProjectManagerModal.tsx';
import { JobStatusBadge } from '../components/StatusBadge.tsx';

const STATUS_OPTIONS: Array<{ key: '' | JobStatus; label: string }> = [
  { key: 'completed', label: '저장됨' },
  { key: '', label: '전체' },
  { key: 'queued', label: '새벽 예약' },
  { key: 'waiting_review', label: '검토 대기' },
  { key: 'running', label: '실행 중' },
  { key: 'discarded', label: '폐기됨' },
  { key: 'failed', label: '실패' },
];

const STATUS_LABEL_MAP = Object.fromEntries(
  STATUS_OPTIONS.map((opt) => [opt.key, opt.label]),
) as Record<'' | JobStatus, string>;

export function SavedPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { useCases, clock } = useAppServices();
  const [searchParams, setSearchParams] = useSearchParams();

  const viewMode = searchParams.get('view') === 'all' ? 'all' : 'saved';
  const statusParam = (searchParams.get('status') ?? '') as '' | JobStatus;
  const projectParam = searchParams.get('project');
  const initialProjectFilter =
    projectParam === 'unassigned'
      ? UNASSIGNED_PROJECT_KEY
      : projectParam || ALL_PROJECTS_KEY;

  const [selectedProject, setSelectedProject] = useState<string>(initialProjectFilter);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [projectManagerOpen, setProjectManagerOpen] = useState(false);

  const activeStatusFilter: '' | JobStatus = viewMode === 'saved' ? 'completed' : statusParam;

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['jobs', activeStatusFilter || 'all'],
    queryFn: () =>
      useCases.jobs.listJobs(activeStatusFilter ? { status: activeStatusFilter } : undefined),
    refetchInterval: 5000,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => useCases.projects.listProjects(),
    staleTime: 10_000,
  });

  const { data: stats } = useQuery({
    queryKey: ['job-stats'],
    queryFn: () => useCases.jobs.getStats(),
    refetchInterval: 5000,
  });

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const assignProjectMut = useMutation({
    mutationFn: (params: { jobId: string; projectId: string | null }) => {
      const targetName = params.projectId ? projectMap.get(params.projectId)?.name : undefined;
      return useCases.jobs.assignProject(params.jobId, params.projectId, targetName);
    },
    onSuccess: (updated) => {
      qc.setQueryData(['job', updated.id], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
    },
  });

  const enrichedJobs = useMemo(() => enrichJobsForList(jobs, 2), [jobs]);
  const projectTabs = useMemo(
    () => buildProjectFilterTabs(enrichedJobs, projects),
    [enrichedJobs, projects],
  );

  const effectiveProject = projectTabs.some((t) => t.key === selectedProject)
    ? selectedProject
    : ALL_PROJECTS_KEY;

  const projectScopedJobs = useMemo(
    () =>
      filterAndSortJobs({
        items: enrichedJobs,
        category: 'ALL',
        projectFilter: effectiveProject,
        projects,
        searchQuery: '',
        sortOrder,
      }),
    [enrichedJobs, effectiveProject, projects, sortOrder],
  );

  const categoryTabs = useMemo(() => buildCategoryTabs(projectScopedJobs), [projectScopedJobs]);

  const effectiveCategory = categoryTabs.some((t) => t.key === selectedCategory)
    ? selectedCategory
    : 'ALL';

  const filteredJobs = useMemo(
    () =>
      filterAndSortJobs({
        items: enrichedJobs,
        category: effectiveCategory,
        projectFilter: effectiveProject,
        projects,
        searchQuery: '',
        sortOrder,
      }),
    [enrichedJobs, effectiveCategory, effectiveProject, projects, sortOrder],
  );

  const projectGroups = useMemo(
    () => groupJobsByProject(filteredJobs, projects),
    [filteredJobs, projects],
  );

  // 프로젝트 필터가 '모든 프로젝트'일 때만 프로젝트별로 묶고, 특정 프로젝트 선택 시 평면 목록
  const shouldRenderGrouped = effectiveProject === ALL_PROJECTS_KEY;

  const statusLabel =
    viewMode === 'saved' ? '저장됨' : activeStatusFilter === '' ? '전체 기록' : STATUS_LABEL_MAP[activeStatusFilter];
  const countLabel = buildCountLabel({
    label: statusLabel,
    shown: filteredJobs.length,
    total: jobs.length,
  });
  const sortLabel =
    sortOrder === 'asc' ? '오래된 순' : viewMode === 'saved' ? '최근 저장된 순' : '최근 업데이트 순';

  const now = clock.now();

  const updateProjectFilter = (projectKey: string) => {
    setSelectedProject(projectKey);
    setSelectedCategory('ALL');
    const next = new URLSearchParams(searchParams);
    if (projectKey === ALL_PROJECTS_KEY) {
      next.delete('project');
    } else if (projectKey === UNASSIGNED_PROJECT_KEY) {
      next.set('project', 'unassigned');
    } else {
      next.set('project', projectKey);
    }
    setSearchParams(next);
  };

  // '저장됨'은 기본 뷰(파라미터 없음), 그 외는 view=all&status=X (Inbox 링크 호환)
  const changeStatusFilter = (value: string) => {
    setSelectedCategory('ALL');
    const next = new URLSearchParams(searchParams);
    if (value === 'completed') {
      next.delete('view');
      next.delete('status');
    } else {
      next.set('view', 'all');
      if (value === 'all') next.delete('status');
      else next.set('status', value);
    }
    setSearchParams(next);
  };

  const toggleGroupCollapse = (groupKey: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const renderCard = ({ job, preview }: EnrichedJobItem, hideProjectBadge = false) => {
    const assignedProject: Project | undefined = job.project_id
      ? projectMap.get(job.project_id)
      : undefined;
    const projectColor = assignedProject ? getProjectColorOption(assignedProject.color) : null;
    const dateLabel =
      job.status === 'completed'
        ? formatSavedDateLabel(job.updated_at, now)
        : formatRelativeTime(job.updated_at, now);

    const cardHeaderAndBody = (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-gold-tint text-[10px] font-bold tracking-wide text-gold-deep shrink-0">
              {preview.category}
            </span>
            {!hideProjectBadge && assignedProject && projectColor && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${projectColor.dotClass}`} />
                <span className="truncate max-w-[120px]">{assignedProject.name}</span>
              </span>
            )}
            <span className="text-[11px] text-faint shrink-0">{dateLabel}</span>
          </div>
          {job.parent_job_id && (
            <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-semibold text-gold-deep border border-gold-line px-1.5 py-0.5 rounded">
              <GitBranch className="w-3 h-3" />
              후속
            </span>
          )}
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-ink leading-snug line-clamp-2 break-words">
              {preview.title}
            </h2>
            {preview.bullets.length > 0 && (
              <ul className="space-y-1 text-xs text-muted">
                {preview.bullets.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-faint shrink-0">•</span>
                    <span className="line-clamp-1 break-words">{line}</span>
                  </li>
                ))}
              </ul>
            )}
            {job.error_message && (
              <p className="text-xs text-clay line-clamp-1">{job.error_message}</p>
            )}
          </div>

          {preview.thumbnailUrl && (
            <img
              src={preview.thumbnailUrl}
              alt={preview.title}
              className="w-20 h-20 sm:w-24 sm:h-20 rounded-lg object-cover border border-line bg-soft shrink-0"
            />
          )}
        </div>
      </div>
    );

    return (
      <div
        key={job.id}
        className="rounded-[10px] border border-line hover:border-line-soft bg-white shadow-xs transition-colors overflow-hidden"
      >
        <Link to={`/jobs/${job.id}`} className="block p-4 pb-2.5">
          {cardHeaderAndBody}
        </Link>

        <div className="px-4 py-2 border-t border-soft bg-cream/40 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {job.status === 'completed' ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-olive">
                <Bookmark className="w-3.5 h-3.5 fill-current" />
                저장됨
              </span>
            ) : (
              <JobStatusBadge status={job.status} />
            )}

            {job.next_steps.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-deep border border-gold-line px-1.5 py-0.5 rounded">
                <Play className="w-3 h-3" />
                다음 단계 {job.next_steps.length}개
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1 text-[11px] text-muted">
            <FolderKanban className="w-3 h-3 text-faint shrink-0" />
            <select
              aria-label={`${preview.title} 프로젝트 지정`}
              value={assignedProject ? assignedProject.id : ''}
              disabled={assignProjectMut.isPending}
              onChange={(e) => {
                const nextProjectId = e.target.value || null;
                assignProjectMut.mutate({ jobId: job.id, projectId: nextProjectId });
              }}
              className="max-w-[140px] rounded-md border border-line bg-white px-2 py-0.5 text-[11px] font-medium text-body hover:border-line-soft focus:border-teal focus:outline-none disabled:opacity-50"
            >
              <option value="">미분류</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="-ml-2 p-2 rounded-lg text-paper/70 hover:bg-white/10 transition-colors"
          aria-label="피드로 돌아가기"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        {!isLoading && <span className="text-xs text-paper/60 tracking-wide">{countLabel}</span>}
      </div>

      <div className="sticky top-0 z-20 -mx-4 px-4 py-1.5 bg-[#0c1c1e]/95 backdrop-blur space-y-0.5 border-b border-white/10">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {projectTabs.map((tab) => {
            const active = effectiveProject === tab.key;
            const colorOpt = tab.color ? getProjectColorOption(tab.color) : null;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => updateProjectFilter(tab.key)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  active
                    ? 'border-gold text-paper font-semibold'
                    : 'border-transparent text-paper/55 hover:text-paper'
                }`}
              >
                {colorOpt && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${colorOpt.dotClass}`}
                  />
                )}
                <span>
                  {tab.label} ({tab.count})
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setProjectManagerOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-medium border-b-2 border-transparent text-paper/45 hover:border-gold hover:text-gold transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            관리
          </button>
        </div>

        {categoryTabs.length > 2 && (
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            <span className="shrink-0 pr-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/50">
              유형
            </span>
            {categoryTabs.map((tab) => {
              const active = effectiveCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSelectedCategory(tab.key)}
                  className={`shrink-0 px-2 py-1.5 text-[11px] font-medium border-b-2 transition-colors ${
                    active
                      ? 'border-gold text-paper font-semibold'
                      : 'border-transparent text-paper/55 hover:text-paper'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-paper/60 pt-0.5">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="inline-flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/50">
              상태
            </span>
            <select
              aria-label="상태 필터"
              value={viewMode === 'saved' ? 'completed' : statusParam || 'all'}
              onChange={(e) => changeStatusFilter(e.target.value)}
              className="rounded border border-line-soft bg-white px-2 py-1 text-xs font-semibold text-charcoal focus:border-teal focus:outline-none"
            >
              {STATUS_OPTIONS.map((opt) => {
                const count = statusStatsCount(stats, opt.key);
                return (
                  <option key={opt.key || 'all'} value={opt.key || 'all'}>
                    {opt.label}
                    {count !== undefined ? ` (${count})` : ''}
                  </option>
                );
              })}
            </select>
          </label>

          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
            className="inline-flex items-center gap-1 font-medium text-paper/70 hover:text-paper"
          >
            <span>{sortLabel}</span>
            {sortOrder === 'desc' ? (
              <ArrowDown className="w-3.5 h-3.5" />
            ) : (
              <ArrowUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2.5" aria-label="목록 불러오는 중">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-[10px] border border-line bg-white p-4 space-y-2.5 animate-pulse">
              <div className="flex gap-2">
                <div className="h-3 w-14 bg-soft rounded" />
                <div className="h-3 w-20 bg-soft rounded" />
              </div>
              <div className="h-4 w-3/4 bg-soft rounded" />
              <div className="h-3 w-2/3 bg-soft rounded" />
              <div className="h-3 w-1/2 bg-soft rounded" />
            </div>
          ))}
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="rounded-[10px] border border-line bg-white p-8 text-center space-y-2">
          <Bookmark className="w-7 h-7 text-line-soft mx-auto" />
          <div className="text-sm font-semibold text-body">
            {effectiveProject !== ALL_PROJECTS_KEY
              ? '이 프로젝트에 해당하는 컨텐츠가 없습니다.'
              : viewMode === 'saved'
                ? '저장된 컨텐츠가 아직 없습니다.'
                : '표시할 컨텐츠가 없습니다.'}
          </div>
          <p className="text-xs text-muted">
            {viewMode === 'saved'
              ? '컨텐츠 피드에서 카드를 오른쪽으로 스와이프하거나 저장하기를 누르면 이곳에 보관됩니다.'
              : 'n8n 워크플로에서 새 컨텐츠가 전달되면 이곳에서 상태를 확인할 수 있습니다.'}
          </p>
        </div>
      ) : shouldRenderGrouped ? (
        <div className="space-y-3.5">
          {projectGroups.map((group) => {
            const collapsed = Boolean(collapsedGroups[group.key]);
            const colorOpt = group.color ? getProjectColorOption(group.color) : null;
            return (
              <section key={group.key} className="space-y-2">
                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(group.key)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-soft/90 hover:bg-line/70 transition-colors text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {collapsed ? (
                      <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                    )}
                    {colorOpt ? (
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${colorOpt.dotClass}`} />
                    ) : (
                      <FolderKanban className="w-3.5 h-3.5 text-faint shrink-0" />
                    )}
                    <span className="text-xs font-bold text-charcoal truncate">
                      {group.label}
                    </span>
                    {group.project?.description && (
                      <span className="hidden sm:inline text-[11px] text-muted truncate">
                        · {group.project.description}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-white text-body text-[11px] font-bold border border-line">
                    {group.items.length}
                  </span>
                </button>

                {!collapsed && (
                  <div className="space-y-2.5">
                    {group.items.map((item) => renderCard(item, true))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredJobs.map((item) => renderCard(item, false))}
        </div>
      )}

      <ProjectManagerModal
        open={projectManagerOpen}
        projects={projects}
        onClose={() => setProjectManagerOpen(false)}
        onDeleted={(deletedId) => {
          if (selectedProject === deletedId) {
            updateProjectFilter(ALL_PROJECTS_KEY);
          }
        }}
      />
    </div>
  );
}
