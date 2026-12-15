import type { ArtifactPayload, Checkpoint, JobDetail, JobStatus } from '../../../types/domain';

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
