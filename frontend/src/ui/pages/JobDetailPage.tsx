import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  ExternalLink,
  FolderKanban,
  GitBranch,
  RefreshCw,
} from 'lucide-react';
import { getProjectColorOption } from '../../domain/entities/project.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { ArtifactViewer } from '../components/ArtifactViewer.tsx';
import { DecisionPanel } from '../components/DecisionPanel.tsx';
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
    return <div className="p-12 text-center text-sm text-slate-500">컨텐츠를 불러오는 중...</div>;
  }

  if (review.error || !review.job) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="text-sm text-rose-600">컨텐츠를 찾을 수 없습니다.</div>
        <Link to="/" className="text-xs font-semibold text-indigo-600 hover:underline">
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link
              to={job.status === 'completed' ? '/saved' : '/'}
              className="inline-flex items-center gap-1 hover:text-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {job.status === 'completed' ? '저장함' : '컨텐츠 피드'}
            </Link>
            {job.parent_job_id && (
              <>
                <span>/</span>
                <Link
                  to={`/jobs/${job.parent_job_id}`}
                  className="inline-flex items-center gap-1 text-purple-700 hover:underline"
                >
                  <GitBranch className="w-3 h-3" />
                  원본 컨텐츠로 이동
                </Link>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 break-words">
              {job.title}
            </h1>
            <JobStatusBadge status={job.status} />
          </div>
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span className="font-medium text-indigo-700">{job.source_name}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1.5">
              {currentProjectColor ? (
                <span className={`w-2 h-2 rounded-full ${currentProjectColor.dotClass}`} />
              ) : (
                <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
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
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
              >
                <option value="">프로젝트 없음 (미분류)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </span>
            <span>•</span>
            <span>생성: {new Date(job.created_at).toLocaleString('ko-KR')}</span>
            {job.n8n_execution_id && (
              <>
                <span>•</span>
                <span className="font-mono">exec #{job.n8n_execution_id}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {job.n8n_execution_id && (
            <button
              type="button"
              onClick={review.syncStatus}
              disabled={review.isSyncingStatus}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
            >
              n8n 실행 로그
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {review.notice && (
        <div className="px-4 py-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-center justify-between">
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
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-sm text-rose-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <div className="break-all">{job.error_message}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="order-2 lg:order-1 lg:col-span-4 space-y-5">
          {job.child_jobs.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                실행된 다음 단계 ({job.child_jobs.length})
              </div>
              <div className="space-y-2">
                {job.child_jobs.map((child) => (
                  <Link
                    key={child.id}
                    to={`/jobs/${child.id}`}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {child.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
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
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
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
                          ? 'border-indigo-500 bg-indigo-50/50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          v{cp.version} · {cp.step_name}
                        </span>
                        <CheckpointStatusBadge status={cp.status} />
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {new Date(cp.created_at).toLocaleString('ko-KR')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {job.checkpoints.length === 0 && job.status === 'running' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 text-xs text-slate-500 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400" />
              n8n에서 컨텐츠를 처리 중입니다...
            </div>
          )}
        </div>

        <div className="order-1 lg:order-2 lg:col-span-8 space-y-5">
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

          {review.displayArtifact ? (
            <ArtifactViewer
              artifact={review.displayArtifact}
              sourceName={job.source_name}
              jobTitle={job.title}
              editable={review.isViewingPending}
              onChange={review.updateDraftArtifact}
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
              {job.status === 'running'
                ? 'n8n에서 컨텐츠를 생성하고 있습니다. 완료되면 자동으로 표시됩니다.'
                : '표시할 컨텐츠가 아직 없습니다.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
