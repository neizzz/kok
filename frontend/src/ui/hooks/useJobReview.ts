import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TriggerNextStepsInput } from '../../application/ports/gateways.ts';
import type { ArtifactPayload } from '../../domain/entities/artifact.ts';
import {
  findPendingCheckpoint,
  resolveDisplayArtifact,
  resolveSelectedCheckpoint,
  shouldPollJob,
  type Checkpoint,
  type DecisionAction,
} from '../../domain/entities/job.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

export function useJobReview(
  jobId: string | undefined,
  onNextStepCreated: (childJobId: string) => void,
) {
  const qc = useQueryClient();
  const { useCases, notifier } = useAppServices();

  const [selectedCpId, setSelectedCpId] = useState<string | null>(null);
  const [editedArtifact, setEditedArtifact] = useState<ArtifactPayload | null>(null);
  const [hasArtifactEdited, setHasArtifactEdited] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => useCases.jobs.getJobDetail(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (q) => (shouldPollJob(q.state.data?.status) ? 3000 : false),
  });

  const job = query.data;
  const pendingCp = findPendingCheckpoint(job);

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
      useCases.jobs.submitReviewDecision({
        jobId: jobId!,
        checkpointId: cpId,
        decision: {
          action,
          feedback,
          edited_artifact: hasArtifactEdited ? editedArtifact : null,
        },
      }),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      setHasArtifactEdited(false);
      notifier.success('결정이 반영되었습니다.');
    },
    onError: (err: Error) => setNotice(`오류: ${err.message}`),
  });

  const discardMut = useMutation({
    mutationFn: () => useCases.jobs.discardJob(jobId!),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      setNotice('컨텐츠를 버렸습니다.');
    },
    onError: (err: Error) => setNotice(`폐기 오류: ${err.message}`),
  });

  const nextStepsMut = useMutation({
    mutationFn: (payload: TriggerNextStepsInput) =>
      useCases.jobs.triggerNextSteps(jobId!, {
        ...payload,
        edited_artifact: hasArtifactEdited ? editedArtifact : payload.edited_artifact,
      }),
    onSuccess: (res) => {
      qc.setQueryData(['job', jobId], res.parent);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      setHasArtifactEdited(false);
      if (res.child_jobs.length === 1 && res.child_jobs[0]) {
        onNextStepCreated(res.child_jobs[0].id);
      } else if (res.child_jobs.length > 1) {
        setNotice(`선택한 다음 단계 ${res.child_jobs.length}건이 실행되었습니다. 아래 파생 컨텐츠 목록에서 확인할 수 있습니다.`);
      }
    },
    onError: (err: Error) => setNotice(`다음 단계 실행 오류: ${err.message}`),
  });

  const syncMut = useMutation({
    mutationFn: () => useCases.jobs.syncJobStatus(jobId!),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      setNotice('n8n 실행 상태와 동기화했습니다.');
    },
    onError: (err: Error) => setNotice(`상태 동기화 실패: ${err.message}`),
  });

  const assignProjectMut = useMutation({
    mutationFn: (params: { projectId: string | null; projectName?: string }) =>
      useCases.jobs.assignProject(jobId!, params.projectId, params.projectName),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err: Error) => setNotice(`프로젝트 변경 실패: ${err.message}`),
  });

  const selectedCp = job ? resolveSelectedCheckpoint(job, selectedCpId) : undefined;
  const isViewingPending = Boolean(pendingCp && selectedCp?.id === pendingCp.id);
  const displayArtifact = job
    ? resolveDisplayArtifact({ job, pendingCp, selectedCp, editedArtifact })
    : null;

  const selectCheckpoint = (cp: Checkpoint) => {
    setSelectedCpId(cp.id);
    if (cp.status === 'pending') {
      setEditedArtifact(cp.artifact);
      setHasArtifactEdited(false);
    }
  };

  const updateDraftArtifact = (updated: ArtifactPayload) => {
    setEditedArtifact(updated);
    setHasArtifactEdited(true);
  };

  return {
    job,
    isLoading: query.isLoading,
    error: query.error,
    pendingCp,
    selectedCp,
    isViewingPending,
    displayArtifact,
    editedArtifact,
    hasArtifactEdited,
    notice,
    dismissNotice: () => setNotice(null),
    selectCheckpoint,
    updateDraftArtifact,
    submitDecision: (action: DecisionAction, feedback = '') => {
      if (!pendingCp) return;
      decisionMut.mutate({ cpId: pendingCp.id, action, feedback });
    },
    isSubmittingDecision: decisionMut.isPending,
    discardJob: () => discardMut.mutate(),
    isDiscarding: discardMut.isPending,
    triggerNextSteps: (payload: TriggerNextStepsInput) => nextStepsMut.mutate(payload),
    isTriggeringNextSteps: nextStepsMut.isPending,
    syncStatus: () => syncMut.mutate(),
    isSyncingStatus: syncMut.isPending,
    assignProject: (projectId: string | null, projectName?: string) =>
      assignProjectMut.mutate({ projectId, projectName }),
    isAssigningProject: assignProjectMut.isPending,
  };
}
