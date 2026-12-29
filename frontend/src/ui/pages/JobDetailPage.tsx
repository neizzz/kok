import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Clock,
  ExternalLink,
  FolderKanban,
  GitBranch,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { getProjectColorOption } from '../../domain/entities/project.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { ArtifactViewer } from '../components/ArtifactViewer.tsx';
import { DecisionPanel } from '../components/DecisionPanel.tsx';
import { PageHeader } from '../components/PageHeader.tsx';
import { CheckpointStatusBadge, JobStatusBadge } from '../components/StatusBadge.tsx';
import { useJobReview } from '../hooks/useJobReview.ts';

export function JobDetailPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { useCases } = useAppServices();

  const review = useJobReview(jobId, (childJobId) => navigate(`/jobs/${childJobId}`));

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => useCases.projects.listProjects(),
    staleTime: 10_000,
  });

  if (review.isLoading) {
    return <div className="p-12 text-center text-sm text-paper/60">컨텐츠를 불러오는 중...</div>;
  }

  if (review.error || !review.job) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="text-sm text-clay">컨텐츠를 찾을 수 없습니다.</div>
        <Link to="/" className="text-xs font-semibold text-gold hover:underline">
          피드로 돌아가기
        </Link>
      </div>
    );
  }

  const { job } = review;
  const currentProject = job.project_id
    ? projects.find((p) => p.id === job.project_id)
    : undefined;
  const currentProjectColor = currentProject
    ? getProjectColorOption(currentProject.color)
    : null;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-2 text-xs text-paper/55">
        <Link
          to={job.status === 'completed' ? '/saved' : '/'}
          className="inline-flex items-center gap-1 hover:text-paper"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {job.status === 'completed' ? '저장함' : '컨텐츠 피드'}
        </Link>
        {job.parent_job_id && (
          <>
            <span>/</span>
            <Link
              to={`/jobs/${job.parent_job_id}`}
              className="inline-flex items-center gap-1 text-gold-deep hover:underline"
            >
              <GitBranch className="w-3 h-3" />
              원본 컨텐츠로 이동
            </Link>
          </>
        )}
      </div>

      <PageHeader
        eyebrow="KOK · Content"
        title={<span className="break-words">{job.title}</span>}
        meta={<JobStatusBadge status={job.status} />}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {job.n8n_execution_id && (
              <button
                type="button"
                onClick={review.syncStatus}
                disabled={review.isSyncingStatus}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded border border-line-soft bg-white hover:bg-cream text-xs font-medium text-body"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${review.isSyncingStatus ? 'animate-spin' : ''}`}
                />
                n8n 상태 동기화
              </button>
            )}
            {job.n8n_execution_url && (
              <a
                href={useCases.settings.resolveExternalUrl(job.n8n_execution_url)}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded bg-white hover:bg-cream text-body border border-line-soft text-xs font-medium"
              >
                n8n 실행 로그
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        }
      />

      {review.notice && (
        <div className="px-4 py-2.5 rounded-lg bg-gold-tint border border-gold-line text-xs text-ink flex items-center justify-between">
          <span>{review.notice}</span>
          <button
            type="button"
            onClick={review.dismissNotice}
            className="font-semibold hover:underline"
          >
            닫기
          </button>
        </div>
      )}

      {job.error_message && (
        <div className="px-4 py-3 rounded-lg bg-clay-tint border border-clay-line flex items-start gap-2.5 text-sm text-clay">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-clay" />
          <div className="break-all">{job.error_message}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="order-2 lg:order-1 lg:col-span-4 space-y-4">
          <div className="bg-white rounded-lg border border-line p-5 space-y-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-deep">
              정보
            </div>
            <dl className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
                  프로젝트
                </dt>
                <dd className="min-w-0 flex items-center justify-end gap-1.5">
                  {currentProjectColor ? (
                    <span className={`w-2 h-2 rounded-full shrink-0 ${currentProjectColor.dotClass}`} />
                  ) : (
                    <FolderKanban className="w-3.5 h-3.5 text-faint shrink-0" />
                  )}
                  <select
                    aria-label="컨텐츠 프로젝트 선택"
                    value={currentProject ? currentProject.id : ''}
                    disabled={review.isAssigningProject}
                    onChange={(e) => {
                      const nextId = e.target.value || null;
                      const nextName = nextId
                        ? projects.find((p) => p.id === nextId)?.name
                        : undefined;
                      review.assignProject(nextId, nextName);
                    }}
                    className="max-w-[170px] rounded border border-line bg-white px-2 py-1 text-xs font-medium text-body hover:border-line-soft focus:border-gold focus:outline-none disabled:opacity-50"
                  >
                    <option value="">미분류</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
                  소스
                </dt>
                <dd className="text-right font-medium text-gold-deep truncate">
                  {job.source_name}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
                  생성
                </dt>
                <dd className="text-right text-body">
                  {new Date(job.created_at).toLocaleString('ko-KR')}
                </dd>
              </div>
              {job.n8n_execution_id && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">
                    실행
                  </dt>
                  <dd className="text-right font-mono text-body">#{job.n8n_execution_id}</dd>
                </div>
              )}
            </dl>
          </div>

          {job.child_jobs.length > 0 && (
            <div className="bg-white rounded-lg border border-line shadow-xs p-5 space-y-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-deep">
                실행된 다음 단계 ({job.child_jobs.length})
              </div>
              <div className="space-y-2">
                {job.child_jobs.map((child) => (
                  <Link
                    key={child.id}
                    to={`/jobs/${child.id}`}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-line hover:border-gold-line-strong hover:bg-cream transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">
                        {child.title}
                      </div>
                      <div className="text-[11px] text-muted">
                        {new Date(child.created_at).toLocaleString('ko-KR')}
                      </div>
                    </div>
                    <JobStatusBadge status={child.status} />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {job.checkpoints.length > 0 && (
            <div className="bg-white rounded-lg border border-line shadow-xs p-5 space-y-3">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-deep">
                검토 이력 ({job.checkpoints.length})
              </div>
              <div className="space-y-2">
                {job.checkpoints.map((cp) => {
                  const active = review.selectedCp?.id === cp.id;
                  return (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => review.selectCheckpoint(cp)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        active
                          ? 'border-ink bg-gold-tint/50'
                          : 'border-line hover:bg-cream'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink">
                          v{cp.version} · {cp.step_name}
                        </span>
                        <CheckpointStatusBadge status={cp.status} />
                      </div>
                      <div className="text-[11px] text-muted mt-1">
                        {new Date(cp.created_at).toLocaleString('ko-KR')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {job.checkpoints.length === 0 && job.status === 'running' && (
            <div className="bg-white rounded-lg border border-line shadow-xs p-5 text-xs text-muted flex items-center gap-2">
              <Clock className="w-4 h-4 text-faint" />
              n8n에서 컨텐츠를 처리 중입니다...
            </div>
          )}
        </div>

        <div className="order-1 lg:order-2 lg:col-span-8 space-y-5">
          {review.displayArtifact ? (
            <ArtifactViewer
              artifact={review.displayArtifact}
              sourceName={job.source_name}
              jobTitle={job.title}
              editable={review.isViewingPending}
              onChange={review.updateDraftArtifact}
            />
          ) : (
            <div className="py-12 text-center text-sm text-paper/50">
              {job.status === 'running'
                ? 'n8n에서 컨텐츠를 생성하고 있습니다. 완료되면 자동으로 표시됩니다.'
                : '표시할 컨텐츠가 아직 없습니다.'}
            </div>
          )}

          <DecisionPanel
            jobStatus={job.status}
            pendingCheckpoint={review.pendingCp}
            hasArtifactEdited={review.hasArtifactEdited}
            isSubmittingDecision={review.isSubmittingDecision}
            isDiscarding={review.isDiscarding}
            onDecision={review.submitDecision}
            onDiscardJob={review.discardJob}
            nextSteps={job.next_steps}
            isTriggeringNextSteps={review.isTriggeringNextSteps}
            onTriggerNextSteps={review.triggerNextSteps}
          />

          {review.isViewingPending && <div aria-hidden="true" className="h-20 lg:hidden" />}
        </div>
      </div>

      {review.isViewingPending && review.pendingCp && (
        <div className="fixed inset-x-0 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-20 lg:hidden px-3">
          <div className="mx-auto max-w-md flex items-center gap-2 rounded-xl border border-gold-line bg-white/95 backdrop-blur shadow-xl shadow-ink/10 p-2 pl-3.5">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-deep">
                검토 대기
              </div>
              <div className="text-xs font-bold text-ink truncate">
                {review.pendingCp.step_name}
              </div>
            </div>
            <button
              type="button"
              disabled={review.isSubmittingDecision}
              onClick={() => {
                if (window.confirm('이 컨텐츠를 버리시겠습니까?')) {
                  review.submitDecision('discard');
                }
              }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-clay-line text-clay hover:bg-clay hover:text-white disabled:opacity-40 text-xs font-semibold transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              버리기
            </button>
            <button
              type="button"
              disabled={review.isSubmittingDecision}
              onClick={() => review.submitDecision('approve')}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-ink hover:bg-brick disabled:opacity-40 text-paper text-xs font-semibold transition-colors"
            >
              <Bookmark className="w-4 h-4 fill-current" />
              저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
