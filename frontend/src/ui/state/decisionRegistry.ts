export interface InFlightDecision {
  jobId: string;
  checkpointId: string;
  startedAt: number;
}

/** 서버 결정 커밋 전 n8n resume 대기(기본 20s)를 고려한 안전 상한. */
const MAX_IN_FLIGHT_MS = 30_000;

export class DecisionInFlightRegistry {
  private entries = new Map<string, InFlightDecision>();

  begin(jobId: string, checkpointId: string, now: number): void {
    this.entries.set(checkpointId, { jobId, checkpointId, startedAt: now });
  }

  end(checkpointId: string): void {
    this.entries.delete(checkpointId);
  }

  isPending(checkpointId: string, now: number): boolean {
    return this.activeEntry(checkpointId, now) !== null;
  }

  activeJobIds(now: number): string[] {
    const jobIds: string[] = [];
    for (const entry of [...this.entries.values()]) {
      if (this.activeEntry(entry.checkpointId, now)) {
        jobIds.push(entry.jobId);
      }
    }
    return jobIds;
  }

  clear(): void {
    this.entries.clear();
  }

  private activeEntry(checkpointId: string, now: number): InFlightDecision | null {
    const entry = this.entries.get(checkpointId);
    if (!entry) return null;
    if (now - entry.startedAt >= MAX_IN_FLIGHT_MS) {
      this.entries.delete(checkpointId);
      return null;
    }
    return entry;
  }
}

/** 세션 전역 단일 인스턴스: 화면 unmount/remount와 고아(orphan) 뮤테이션에도 유지된다. */
export const decisionRegistry = new DecisionInFlightRegistry();
