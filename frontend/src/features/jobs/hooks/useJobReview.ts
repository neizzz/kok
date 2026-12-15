import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../api/client';
import type { ArtifactPayload, Checkpoint, DecisionAction } from '../../../types/domain';
import {
  findPendingCheckpoint,
  resolveDisplayArtifact,
  resolveSelectedCheckpoint,
  shouldPollJob,
} from '../model/reviewSelectors';

export function useJobReview(jobId: string | undefined, onFollowUpCreated: (childJobId: string) => void) {
  const qc = useQueryClient();

  const [selectedCpId, setSelectedCpId] = useState<string | null>(null);
  const [editedArtifact, setEditedArtifact] = useState<ArtifactPayload | null>(null);
  const [hasArtifactEdited, setHasArtifactEdited] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => api.getJobDetail(jobId!),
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
      onFollowUpCreated(childJob.id);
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
    submitDecision: (action: DecisionAction, feedback: string) => {
      if (!pendingCp) return;
      decisionMut.mutate({ cpId: pendingCp.id, action, feedback });
    },
    isSubmittingDecision: decisionMut.isPending,
    triggerFollowUp: (payload: {
      action_id?: string;
      label?: string;
      webhook_url?: string;
      inputs?: Record<string, unknown>;
    }) => followUpMut.mutate(payload),
    isTriggeringFollowUp: followUpMut.isPending,
    syncStatus: () => syncMut.mutate(),
    isSyncingStatus: syncMut.isPending,
  };
}
