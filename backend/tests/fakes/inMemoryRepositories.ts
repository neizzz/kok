import type {
  BlueprintRepository,
  CheckpointRepository,
  JobRepository,
  ListJobsFilter,
  ListSchedulesFilter,
  ScheduleRepository,
  SettingsRepository,
} from '../../src/application/ports/repositories.js';
import { Blueprint } from '../../src/domain/entities/blueprint.js';
import { Checkpoint } from '../../src/domain/entities/checkpoint.js';
import { Job, type JobStats } from '../../src/domain/entities/job.js';
import { Schedule } from '../../src/domain/entities/schedule.js';
import type { RuntimeSettings } from '../../src/domain/entities/settings.js';

export class InMemoryBlueprintRepository implements BlueprintRepository {
  private readonly items = new Map<string, Blueprint>();

  async list(limit = 200): Promise<Blueprint[]> {
    return Array.from(this.items.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async findById(id: string): Promise<Blueprint | null> {
    return this.items.get(id) ?? null;
  }

  async findBySlug(slug: string): Promise<Blueprint | null> {
    for (const bp of this.items.values()) {
      if (bp.slug === slug) return bp;
    }
    return null;
  }

  async insert(blueprint: Blueprint): Promise<void> {
    this.items.set(blueprint.id, blueprint);
  }

  async update(blueprint: Blueprint): Promise<void> {
    this.items.set(blueprint.id, blueprint);
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }
}

export class InMemoryJobRepository implements JobRepository {
  private readonly items = new Map<string, Job>();

  async list(filter: ListJobsFilter): Promise<Job[]> {
    return Array.from(this.items.values())
      .filter((job) => {
        if (filter.status && job.status !== filter.status) return false;
        if (filter.blueprintId && job.blueprintId !== filter.blueprintId) return false;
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

export class InMemoryScheduleRepository implements ScheduleRepository {
  private readonly items = new Map<string, Schedule>();

  async list(filter: ListSchedulesFilter): Promise<Schedule[]> {
    return Array.from(this.items.values())
      .filter((s) => {
        if (filter.status && s.status !== filter.status) return false;
        if (filter.blueprintId && s.blueprintId !== filter.blueprintId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, filter.limit);
  }

  async findById(id: string): Promise<Schedule | null> {
    return this.items.get(id) ?? null;
  }

  async insert(schedule: Schedule): Promise<void> {
    this.items.set(schedule.id, schedule);
  }

  async update(schedule: Schedule): Promise<void> {
    this.items.set(schedule.id, schedule);
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }

  async claimNextDue(now: Date, lockUntil: Date): Promise<Schedule | null> {
    const due = Array.from(this.items.values())
      .filter(
        (s) =>
          s.status === 'active' &&
          s.nextRunAt !== null &&
          s.nextRunAt.getTime() <= now.getTime() &&
          (s.lockedUntil === null || s.lockedUntil.getTime() <= now.getTime()),
      )
      .sort((a, b) => a.nextRunAt!.getTime() - b.nextRunAt!.getTime());

    const next = due[0];
    if (!next) return null;

    const locked = new Schedule({
      ...next.toProps(),
      lockedUntil: lockUntil,
    });
    this.items.set(locked.id, locked);
    return locked;
  }
}
