import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  ExternalLink,
  GitBranch,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api/client';
import { ArtifactViewer } from '../components/ArtifactViewer';
import { DecisionPanel } from '../components/DecisionPanel';
import { CheckpointStatusBadge, JobStatusBadge } from '../components/StatusBadge';
import type { ArtifactPayload, DecisionAction } from '../types/domain';

export function JobDetailPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [selectedCpId, setSelectedCpId] = useState<string | null>(null);
  const [editedArtifact, setEditedArtifact] = useState<ArtifactPayload | null>(null);
  const [hasArtifactEdited, setHasArtifactEdited] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: job, isLoading, error } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => api.getJobDetail(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      return st === 'running' || st === 'queued' || st === 'waiting_review' ? 3000 : false;
    },
  });

  const pendingCp = job?.checkpoints.find((c) => c.status === 'pending');

  // Auto-select latest pending checkpoint or latest revision when job loads/updates
  useEffect(() => {
    if (!job) return;
    if (pendingCp) {
      setSelectedCpId((prev) => {
        const prevExists = job.checkpoints.some((c) => c.id === prev);
        if (!prev || !prevExists || prev !== pendingCp.id) {
          setEditedArtifact(pendingCp.artifact);
          setHasArtifactEdited(false);
          return pendingCp.id;
        }
        return prev;
      });
    } else if (job.checkpoints.length > 0 && !selectedCpId) {
      setSelectedCpId(job.checkpoints[0].id);
    }
  }, [job, pendingCp, selectedCpId]);

  const decisionMut = useMutation({
    mutationFn: ({
      cpId,
      action,
      feedback,
    }: {
      cpId: string;
      action: DecisionAction;
      feedback: string;
    }) =>
      api.submitDecision(jobId!, cpId, {
        action,
        feedback,
        edited_artifact: hasArtifactEdited ? editedArtifact : null,
      }),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      setHasArtifactEdited(false);
      setNotice('결정이 n8n Wait 노드로 전송되었습니다.');
    },
    onError: (err: Error) => setNotice(`오류: ${err.message}`),
  });

  const followUpMut = useMutation({
    mutationFn: (payload: {
      action_id?: string;
      label?: string;
      webhook_url?: string;
      inputs?: Record<string, unknown>;
    }) => api.triggerFollowUp(jobId!, payload),
    onSuccess: (childJob) => {
      qc.invalidateQueries({ queryKey: ['job', jobId] });
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      navigate(`/jobs/${childJob.id}`);
    },
    onError: (err: Error) => setNotice(`후속 작업 실행 오류: ${err.message}`),
  });

  const syncMut = useMutation({
    mutationFn: () => api.syncJobStatus(jobId!),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      setNotice('n8n 실행 상태와 동기화했습니다.');
    },
    onError: (err: Error) => setNotice(`상태 동기화 실패: ${err.message}`),
  });

  if (isLoading) {
    return <div className="p-12 text-center text-sm text-slate-500">작업을 불러오는 중...</div>;
  }

  if (error || !job) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="text-sm text-rose-600">작업을 찾을 수 없습니다.</div>
        <Link to="/" className="text-xs font-semibold text-indigo-600 hover:underline">
          목록으로 돌아가기
        </Link>
      </div>
    );
  }

  const selectedCp = job.checkpoints.find((c) => c.id === selectedCpId) ?? job.checkpoints[0];
  const isViewingPending = Boolean(pendingCp && selectedCp?.id === pendingCp.id);

  const displayArtifact: ArtifactPayload | null = isViewingPending
    ? editedArtifact ?? pendingCp!.artifact
    : selectedCp
      ? selectedCp.decision?.edited_artifact ?? selectedCp.artifact
      : job.final_artifact ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link to="/" className="inline-flex items-center gap-1 hover:text-slate-800">
              <ArrowLeft className="w-3.5 h-3.5" />
              검토 대기함
            </Link>
            {job.parent_job_id && (
              <>
                <span>/</span>
                <Link
                  to={`/jobs/${job.parent_job_id}`}
                  className="inline-flex items-center gap-1 text-purple-700 hover:underline"
                >
                  <GitBranch className="w-3 h-3" />
                  원본 작업으로 이동
                </Link>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{job.title}</h1>
            <JobStatusBadge status={job.status} />
          </div>
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span className="font-medium text-indigo-700">{job.blueprint_name}</span>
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

        <div className="flex items-center gap-2">
          {job.n8n_execution_id && (
            <button
              type="button"
              onClick={() => syncMut.mutate()}
              disabled={syncMut.isPending}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncMut.isPending ? 'animate-spin' : ''}`} />
              n8n 상태 동기화
            </button>
          )}
          {job.n8n_execution_url && (
            <a
              href={job.n8n_execution_url}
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

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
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
        {/* Left column: Revision Timeline, Inputs, Lineage */}
        <div className="lg:col-span-4 space-y-5">
          {/* Checkpoint Revisions */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              검토 체크포인트 히스토리 ({job.checkpoints.length})
            </div>
            {job.checkpoints.length === 0 ? (
              <div className="text-xs text-slate-500 py-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" />
                {job.status === 'running'
                  ? 'n8n 워크플로가 초안을 생성 중입니다...'
                  : '기록된 체크포인트가 없습니다.'}
              </div>
            ) : (
              <div className="space-y-2">
                {job.checkpoints.map((cp) => {
                  const active = selectedCp?.id === cp.id;
                  return (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => {
                        setSelectedCpId(cp.id);
                        if (cp.status === 'pending') {
                          setEditedArtifact(cp.artifact);
                          setHasArtifactEdited(false);
                        }
                      }}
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
                      {cp.decision?.feedback && (
                        <div className="mt-2 text-xs text-slate-700 bg-white/80 border border-slate-200/80 rounded px-2 py-1">
                          피드백: {cp.decision.feedback}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inputs */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              입력 파라미터
            </div>
            {Object.keys(job.inputs).length === 0 ? (
              <div className="text-xs text-slate-400">입력값 없음</div>
            ) : (
              <dl className="space-y-1.5 text-xs">
                {Object.entries(job.inputs).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 py-1 border-b border-slate-100 last:border-0">
                    <dt className="font-mono text-slate-500">{k}</dt>
                    <dd className="text-slate-800 text-right break-all">
                      {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {/* Child Follow-up Jobs */}
          {job.child_jobs.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                파생된 후속 작업 ({job.child_jobs.length})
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
        </div>

        {/* Right column: Decision Panel + Artifact Viewer */}
        <div className="lg:col-span-8 space-y-5">
          <DecisionPanel
            jobStatus={job.status}
            pendingCheckpoint={pendingCp}
            editedArtifact={editedArtifact}
            hasArtifactEdited={hasArtifactEdited}
            isSubmittingDecision={decisionMut.isPending}
            onDecision={(action, feedback) => {
              if (!pendingCp) return;
              decisionMut.mutate({ cpId: pendingCp.id, action, feedback });
            }}
            followUpActions={job.follow_up_actions}
            isTriggeringFollowUp={followUpMut.isPending}
            onTriggerFollowUp={(payload) => followUpMut.mutate(payload)}
          />

          {displayArtifact ? (
            <ArtifactViewer
              artifact={displayArtifact}
              editable={isViewingPending}
              onChange={(updated) => {
                setEditedArtifact(updated);
                setHasArtifactEdited(true);
              }}
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
              {job.status === 'running'
                ? 'n8n 워크플로가 컨텐츠를 생성하고 있습니다. 완료 또는 체크포인트 도착 시 자동으로 표시됩니다.'
                : '표시할 산출물이 아직 없습니다.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
