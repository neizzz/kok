import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  GitBranch,
  HardDriveDownload,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { useAppServices } from '../app/AppServicesContext.tsx';
import {
  ArtifactViewer,
  ArtifactTabSwitcher,
  type ArtifactViewTab,
} from '../components/ArtifactViewer.tsx';
import { BackButton } from '../components/BackButton.tsx';
import { BottomSheet } from '../components/BottomSheet.tsx';
import { DecisionPanel, NextStepsPanel } from '../components/DecisionPanel.tsx';
import { PageHeader } from '../components/PageHeader.tsx';
import { SaveAssetSheet } from '../components/SaveAssetSheet.tsx';
import { JobStatusBadge } from '../components/StatusBadge.tsx';
import { useJobReview } from '../hooks/useJobReview.ts';

export function JobDetailPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { useCases } = useAppServices();
  const [artifactTab, setArtifactTab] = useState<ArtifactViewTab>('preview');
  const [nextSheetOpen, setNextSheetOpen] = useState(false);
  const [saveAssetOpen, setSaveAssetOpen] = useState(false);

  const review = useJobReview(jobId, (childJobId) => navigate(`/jobs/${childJobId}`));

  const { data: allAssets = [] } = useQuery({
    queryKey: ['assets'],
    queryFn: () => useCases.assets.listAssets(),
    staleTime: 10_000,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => useCases.projects.listProjects(),
    staleTime: 30_000,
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
  const metadataEntries = Object.entries(review.displayArtifact?.metadata ?? {});
  const hasSidebar = job.child_jobs.length > 0 || (job.checkpoints.length === 0 && job.status === 'running');
  const linkedAssets = allAssets.filter((a) => a.source_job_ids.includes(job.id));
  const assignedProjectName = job.project_id
    ? (projects.find((p) => p.id === job.project_id)?.name ?? null)
    : null;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-paper/55">
            <BackButton
              to={job.status === 'completed' ? '/saved' : '/'}
              label={job.status === 'completed' ? '저장함으로 돌아가기' : '컨텐츠 피드로 돌아가기'}
            />
            {job.parent_job_id && (
              <Link
                to={`/jobs/${job.parent_job_id}`}
                className="inline-flex items-center gap-1 text-gold-deep hover:underline"
              >
                <GitBranch className="w-3 h-3" />
                원본 컨텐츠로 이동
              </Link>
            )}
          </div>
          <span className="inline-flex shrink-0 items-center gap-2.5">
            <JobStatusBadge status={job.status} />
            {review.displayArtifact && (
              <ArtifactTabSwitcher
                tab={artifactTab}
                editable={review.isViewingPending}
                onChange={setArtifactTab}
              />
            )}
          </span>
        </div>

        <PageHeader
          title={<span className="break-words">{job.title}</span>}
          actions={
            <div className="flex flex-nowrap items-center gap-2">
              {review.displayArtifact && (
                <button
                  type="button"
                  onClick={() => setSaveAssetOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 px-3 py-2 rounded-lg border border-gold/50 bg-gold/15 hover:bg-gold/25 text-xs font-semibold text-gold transition-colors"
                >
                  <HardDriveDownload className="w-3.5 h-3.5" />
                  {linkedAssets.length > 0 ? `에셋 보관됨 (${linkedAssets.length})` : '에셋 저장'}
                </button>
              )}
              {linkedAssets.length > 0 && (
                <Link
                  to={`/studio/${linkedAssets[0].project_key}`}
                  className="inline-flex shrink-0 items-center gap-1.5 px-3 py-2 rounded-lg border border-paper/20 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-paper transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 text-gold" />
                  스튜디오에서 보기
                </Link>
              )}
              {job.n8n_execution_id && (
                <button
                  type="button"
                  onClick={review.syncStatus}
                  disabled={review.isSyncingStatus}
                  className="hidden sm:inline-flex shrink-0 items-center gap-1.5 px-3 py-2 rounded border border-line-soft bg-white hover:bg-cream text-xs font-medium text-body"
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
                  className="hidden sm:inline-flex shrink-0 items-center gap-1.5 px-3 py-2 rounded bg-white hover:bg-cream text-body border border-line-soft text-xs font-medium"
                >
                  n8n 실행 로그
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          }
        />
      </div>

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

      <div className={hasSidebar ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : ''}>
        {hasSidebar && (
          <div className="order-2 lg:order-1 lg:col-span-4 space-y-4">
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

            {job.checkpoints.length === 0 && job.status === 'running' && (
              <div className="bg-white rounded-lg border border-line shadow-xs p-5 text-xs text-muted flex items-center gap-2">
                <Clock className="w-4 h-4 text-faint" />
                n8n에서 컨텐츠를 처리 중입니다...
              </div>
            )}
          </div>
        )}

        <div
          className={
            hasSidebar
              ? 'order-1 lg:order-2 lg:col-span-8 space-y-5'
              : 'space-y-5'
          }
        >
          {review.displayArtifact ? (
            <ArtifactViewer
              artifact={review.displayArtifact}
              sourceName={job.source_name}
              jobTitle={job.title}
              editable={review.isViewingPending}
              tab={artifactTab}
              onTabChange={setArtifactTab}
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
            onOpenNextSteps={() => setNextSheetOpen(true)}
          />

        </div>
      </div>

      <section className="space-y-3 pt-1">
        {metadataEntries.length > 0 && (
          <div>
            <div className="text-xs font-medium text-paper/60 mb-2">메타데이터</div>
            <div className="flex flex-wrap gap-2">
              {metadataEntries.map(([k, v]) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-soft text-xs text-body"
                >
                  <span className="font-semibold text-muted">{k}:</span>
                  <span>{typeof v === 'object' ? JSON.stringify(v) : String(v ?? '-')}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <BottomSheet
        open={nextSheetOpen}
        onClose={() => setNextSheetOpen(false)}
        title="다음 단계 실행"
      >
        <NextStepsPanel
          nextSteps={job.next_steps}
          isWaiting={job.status === 'waiting_review' && Boolean(review.pendingCp)}
          isTriggeringNextSteps={review.isTriggeringNextSteps}
          onTriggerNextSteps={review.triggerNextSteps}
        />
      </BottomSheet>

      <SaveAssetSheet
        open={saveAssetOpen}
        onClose={() => setSaveAssetOpen(false)}
        job={job}
        artifact={review.displayArtifact}
        projectName={assignedProjectName}
      />
    </div>
  );
}
