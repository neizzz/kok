import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TriggerNextStepsInput } from '../../application/ports/gateways.ts';
import type { ArtifactPayload } from '../../domain/entities/artifact.ts';
import {
  findPendingCheckpoint,
  resolveDisplayArtifact,
  resolveSelectedCheckpoint,
  shouldPollJobDetail,
  type Checkpoint,
  type DecisionAction,
} from '../../domain/entities/job.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

interface JobReviewHandlers {
  /** 다음 단계 실행이 반영됐을 때 (실행 시트 닫기 등). */
  onNextStepsTriggered?: () => void;
  /**
   * 이 상세에서 볼 일이 끝났을 때 (저장·버리기 반영 완료).
   * 화면을 어디로 돌릴지는 호출하는 쪽이 정한다. 'revise' 는 재실행을 지켜보므로 호출하지 않는다.
   */
  onDecided?: () => void;
}

export function useJobReview(
  jobId: string | undefined,
  { onNextStepsTriggered, onDecided }: JobReviewHandlers = {},
) {
  const qc = useQueryClient();
  const { useCases, notifier } = useAppServices();

  const [selectedCpId, setSelectedCpId] = useState<string | null>(null);
  const [editedArtifact, setEditedArtifact] = useState<ArtifactPayload | null>(null);
  const [hasArtifactEdited, setHasArtifactEdited] = useState(false);

  const query = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => useCases.jobs.getJobDetail(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (q) => (shouldPollJobDetail(q.state.data) ? 3000 : false),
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

  // 성공 결과는 앱 공통 토스트로만 알린다. 실패는 전역 MutationCache 가 토스트로 띄우므로 여기서 되풀이하지 않는다.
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
    onSuccess: (updated, { action }) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      setHasArtifactEdited(false);
      notifier.success('결정이 반영되었습니다.');
      // 저장·버리기로 검토가 끝난 상세는 더 보여줄 게 없다 → 목록으로 돌아간다.
      if (action !== 'revise') onDecided?.();
    },
  });

  const discardMut = useMutation({
    mutationFn: () => useCases.jobs.discardJob(jobId!),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      notifier.info('컨텐츠를 버렸습니다.');
      onDecided?.();
    },
  });

  const nextStepsMut = useMutation({
    mutationFn: (payload: TriggerNextStepsInput) =>
      useCases.jobs.triggerNextSteps(jobId!, {
        ...payload,
        edited_artifact: hasArtifactEdited ? editedArtifact : payload.edited_artifact,
      }),
    onSuccess: (res, payload) => {
      qc.setQueryData(['job', jobId], res.parent);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      setHasArtifactEdited(false);
      // 실행 후에도 현재 상세에 머무르며, 실행 버튼만 진행 중 상태로 바뀐다.
      if (payload.execution_mode === 'nightly') {
        notifier.info('새벽작업이 예약되었습니다.');
      } else if (res.child_jobs.length > 0) {
        notifier.success(`다음 단계 ${res.child_jobs.length}건이 실행되었습니다.`);
      } else {
        notifier.success('다음 단계가 실행되었습니다.');
      }
      onNextStepsTriggered?.();
    },
  });

  const syncMut = useMutation({
    mutationFn: () => useCases.jobs.syncJobStatus(jobId!),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      notifier.info('n8n 실행 상태와 동기화했습니다.');
    },
  });

  const assignProjectMut = useMutation({
    mutationFn: (params: { projectId: string | null; projectName?: string }) =>
      useCases.jobs.assignProject(jobId!, params.projectId, params.projectName),
    onSuccess: (updated) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
    },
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
