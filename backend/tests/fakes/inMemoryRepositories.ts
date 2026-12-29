import type {
  CheckpointRepository,
  JobRepository,
  ListJobsFilter,
  ProjectRepository,
  SettingsRepository,
} from '../../src/application/ports/repositories.js';
import { Checkpoint } from '../../src/domain/entities/checkpoint.js';
import { Job, type JobStats } from '../../src/domain/entities/job.js';
import { Project } from '../../src/domain/entities/project.js';
import type { RuntimeSettings } from '../../src/domain/entities/settings.js';

export class InMemoryJobRepository implements JobRepository {
  private readonly items = new Map<string, Job>();

  async list(filter: ListJobsFilter): Promise<Job[]> {
    return Array.from(this.items.values())
      .filter((job) => {
        if (filter.status && job.status !== filter.status) return false;
        if (filter.unassignedOnly && job.projectId !== null) return false;
        if (!filter.unassignedOnly && filter.projectId && job.projectId !== filter.projectId) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, filter.limit);
  }

  async findById(id: string): Promise<Job | null> {
    return this.items.get(id) ?? null;
  }

  async findByParentJobId(parentJobId: string, limit = 50): Promise<Job[]> {
    return Array.from(this.items.values())
      .filter((j) => j.parentJobId === parentJobId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async getStats(): Promise<JobStats> {
    const stats: JobStats = {
      total: 0,
      queued: 0,
      running: 0,
      waitingReview: 0,
      completed: 0,
      discarded: 0,
      failed: 0,
    };
    for (const job of this.items.values()) {
      stats.total += 1;
      switch (job.status) {
        case 'queued':
          stats.queued += 1;
          break;
        case 'running':
          stats.running += 1;
          break;
        case 'waiting_review':
          stats.waitingReview += 1;
          break;
        case 'completed':
          stats.completed += 1;
          break;
        case 'discarded':
          stats.discarded += 1;
          break;
        case 'failed':
          stats.failed += 1;
          break;
      }
    }
    return stats;
  }

  async insert(job: Job): Promise<void> {
    this.items.set(job.id, job);
  }

  async update(job: Job): Promise<void> {
    this.items.set(job.id, job);
  }

  async claimNextQueued(now: Date): Promise<Job | null> {
    const candidates = Array.from(this.items.values())
      .filter((job) => {
        if (job.status !== 'queued') return false;
        const dispatch = job.inputs._scheduled_dispatch as Record<string, unknown> | undefined;
        return Boolean(dispatch && typeof dispatch.webhook_url === 'string');
      })
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    const next = candidates[0];
    if (!next) return null;

    const running = next.markRunning(now);
    this.items.set(running.id, running);
    return running;
  }

  async clearProjectId(projectId: string, now: Date): Promise<void> {
    for (const [id, job] of this.items.entries()) {
      if (job.projectId === projectId) {
        this.items.set(id, job.assignProject(null, now));
      }
    }
  }

  async assignProjectBulk(
    jobIds: string[],
    projectId: string | null,
    now: Date,
  ): Promise<number> {
    let count = 0;
    for (const id of jobIds) {
      const job = this.items.get(id);
      if (job) {
        this.items.set(id, job.assignProject(projectId, now));
        count += 1;
      }
    }
    return count;
  }
}

export class InMemoryProjectRepository implements ProjectRepository {
  private readonly items = new Map<string, Project>();

  async list(): Promise<Project[]> {
    return Array.from(this.items.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  async findById(id: string): Promise<Project | null> {
    return this.items.get(id) ?? null;
  }

  async findByNormalizedName(normalizedName: string): Promise<Project | null> {
    for (const project of this.items.values()) {
      if (project.normalizedName === normalizedName) {
        return project;
      }
    }
    return null;
  }

  async insert(project: Project): Promise<void> {
    this.items.set(project.id, project);
  }

  async update(project: Project): Promise<void> {
    this.items.set(project.id, project);
  }

  async delete(id: string): Promise<void> {
    this.items.delete(id);
  }
}

export class InMemoryCheckpointRepository implements CheckpointRepository {
  private readonly items = new Map<string, Checkpoint>();

  async findByIdAndJobId(checkpointId: string, jobId: string): Promise<Checkpoint | null> {
    const cp = this.items.get(checkpointId);
    if (!cp || cp.jobId !== jobId) return null;
    return cp;
  }

  async findByJobId(jobId: string, limit = 100): Promise<Checkpoint[]> {
    return Array.from(this.items.values())
      .filter((cp) => cp.jobId === jobId)
      .sort((a, b) => b.version - a.version)
      .slice(0, limit);
  }

  async findLatestByJobId(jobId: string): Promise<Checkpoint | null> {
    const list = await this.findByJobId(jobId, 1);
    return list[0] ?? null;
  }

  async countByJobId(jobId: string): Promise<number> {
    let count = 0;
    for (const cp of this.items.values()) {
      if (cp.jobId === jobId) count += 1;
    }
    return count;
  }

  async expirePendingByJobId(jobId: string, now: Date): Promise<void> {
    for (const [id, cp] of this.items.entries()) {
      if (cp.jobId === jobId && cp.status === 'pending') {
        this.items.set(
          id,
          new Checkpoint({
            ...cp.toProps(),
            status: 'expired',
            decidedAt: now,
          }),
        );
      }
    }
  }

  async insert(checkpoint: Checkpoint): Promise<void> {
    this.items.set(checkpoint.id, checkpoint);
  }

  async update(checkpoint: Checkpoint): Promise<void> {
    this.items.set(checkpoint.id, checkpoint);
  }
}

export class InMemorySettingsRepository implements SettingsRepository {
  private stored: Partial<RuntimeSettings> | null = null;

  async getStored(): Promise<Partial<RuntimeSettings> | null> {
    return this.stored ? { ...this.stored } : null;
  }

  async save(settings: RuntimeSettings): Promise<void> {
    this.stored = { ...settings };
  }
}
