import type { Collection, Db } from 'mongodb';
import type {
  CheckpointRepository,
  JobRepository,
  ListJobsFilter,
  ProjectRepository,
  SettingsRepository,
} from '../../application/ports/repositories.js';
import type { Artifact, MediaItem } from '../../domain/entities/artifact.js';
import {
  Checkpoint,
  type CheckpointStatus,
  type Decision,
  type DecisionAction,
} from '../../domain/entities/checkpoint.js';
import { Job, type JobStats, type JobStatus, type NextStepAction } from '../../domain/entities/job.js';
import { Project } from '../../domain/entities/project.js';
import type { RuntimeSettings } from '../../domain/entities/settings.js';

interface ArtifactDoc {
  content_type: Artifact['contentType'];
  title: string;
  body: string;
  media: MediaItem[];
  metadata: Record<string, unknown>;
}

interface DecisionDoc {
  action: DecisionAction;
  feedback: string;
  edited_artifact: ArtifactDoc | null;
  extra_params: Record<string, unknown>;
}

interface NextStepDoc {
  id: string;
  label: string;
  description: string;
  n8n_workflow_id: string | null;
  webhook_url: string;
}

interface JobDoc {
  _id: string;
  project_id?: string | null;
  source_name?: string;
  blueprint_name?: string;
  n8n_workflow_id?: string | null;
  parent_job_id: string | null;
  trigger_action_label: string | null;
  title: string;
  status: JobStatus;
  inputs: Record<string, unknown>;
  next_steps?: NextStepDoc[];
  n8n_execution_id: string | null;
  current_checkpoint_id: string | null;
  final_artifact: ArtifactDoc | null;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
}

interface CheckpointDoc {
  _id: string;
  job_id: string;
  version: number;
  step_key: string;
  step_name: string;
  resume_url: string;
  n8n_execution_id: string | null;
  status: CheckpointStatus;
  artifact: ArtifactDoc;
  available_actions: DecisionAction[];
  decision: DecisionDoc | null;
  created_at: Date;
  decided_at: Date | null;
}

interface ProjectDoc {
  _id: string;
  name: string;
  normalized_name: string;
  description: string;
  color: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SettingsDoc {
  _id: string;
  n8n_base_url?: string;
  n8n_public_url?: string;
  n8n_api_key?: string;
  webhook_secret?: string;
  callback_base_url?: string;
  updated_at?: Date | null;
}

function toArtifactDoc(a: Artifact): ArtifactDoc {
  return {
    content_type: a.contentType,
    title: a.title,
    body: a.body,
    media: a.media,
    metadata: a.metadata,
  };
}

function fromArtifactDoc(doc: ArtifactDoc): Artifact {
  return {
    contentType: doc.content_type ?? 'markdown',
    title: doc.title ?? '',
    body: doc.body ?? '',
    media: doc.media ?? [],
    metadata: doc.metadata ?? {},
  };
}

function toDecisionDoc(d: Decision): DecisionDoc {
  return {
    action: d.action,
    feedback: d.feedback,
    edited_artifact: d.editedArtifact ? toArtifactDoc(d.editedArtifact) : null,
    extra_params: d.extraParams,
  };
}

function fromDecisionDoc(doc: DecisionDoc): Decision {
  return {
    action: doc.action,
    feedback: doc.feedback ?? '',
    editedArtifact: doc.edited_artifact ? fromArtifactDoc(doc.edited_artifact) : null,
    extraParams: doc.extra_params ?? {},
  };
}

function toNextStepDoc(action: NextStepAction): NextStepDoc {
  return {
    id: action.id,
    label: action.label,
    description: action.description,
    n8n_workflow_id: action.n8nWorkflowId,
    webhook_url: action.webhookUrl,
  };
}

function fromNextStepDoc(doc: NextStepDoc): NextStepAction {
  return {
    id: doc.id,
    label: doc.label,
    description: doc.description ?? '',
    n8nWorkflowId: doc.n8n_workflow_id ?? null,
    webhookUrl: doc.webhook_url,
  };
}

function toJobDoc(job: Job): JobDoc {
  return {
    _id: job.id,
    project_id: job.projectId,
    source_name: job.sourceName,
    n8n_workflow_id: job.n8nWorkflowId,
    parent_job_id: job.parentJobId,
    trigger_action_label: job.triggerActionLabel,
    title: job.title,
    status: job.status,
    inputs: job.inputs,
    next_steps: job.nextSteps.map(toNextStepDoc),
    n8n_execution_id: job.n8nExecutionId,
    current_checkpoint_id: job.currentCheckpointId,
    final_artifact: job.finalArtifact ? toArtifactDoc(job.finalArtifact) : null,
    error_message: job.errorMessage,
    created_at: job.createdAt,
    updated_at: job.updatedAt,
  };
}

function fromJobDoc(doc: JobDoc): Job {
  return new Job({
    id: String(doc._id),
    projectId: doc.project_id ?? null,
    sourceName: doc.source_name ?? doc.blueprint_name ?? 'n8n',
    n8nWorkflowId: doc.n8n_workflow_id ?? null,
    parentJobId: doc.parent_job_id ?? null,
    triggerActionLabel: doc.trigger_action_label ?? null,
    title: doc.title,
    status: doc.status,
    inputs: doc.inputs ?? {},
    nextSteps: (doc.next_steps ?? []).map(fromNextStepDoc),
    n8nExecutionId: doc.n8n_execution_id ?? null,
    currentCheckpointId: doc.current_checkpoint_id ?? null,
    finalArtifact: doc.final_artifact ? fromArtifactDoc(doc.final_artifact) : null,
    errorMessage: doc.error_message ?? null,
    createdAt: new Date(doc.created_at),
    updatedAt: new Date(doc.updated_at),
  });
}

function toProjectDoc(project: Project): ProjectDoc {
  return {
    _id: project.id,
    name: project.name,
    normalized_name: project.normalizedName,
    description: project.description,
    color: project.color,
    created_at: project.createdAt,
    updated_at: project.updatedAt,
  };
}

function fromProjectDoc(doc: ProjectDoc): Project {
  return new Project({
    id: String(doc._id),
    name: doc.name,
    description: doc.description ?? '',
    color: doc.color ?? null,
    createdAt: new Date(doc.created_at),
    updatedAt: new Date(doc.updated_at),
  });
}

function toCheckpointDoc(cp: Checkpoint): CheckpointDoc {
  return {
    _id: cp.id,
    job_id: cp.jobId,
    version: cp.version,
    step_key: cp.stepKey,
    step_name: cp.stepName,
    resume_url: cp.resumeUrl,
    n8n_execution_id: cp.n8nExecutionId,
    status: cp.status,
    artifact: toArtifactDoc(cp.artifact),
    available_actions: cp.availableActions,
    decision: cp.decision ? toDecisionDoc(cp.decision) : null,
    created_at: cp.createdAt,
    decided_at: cp.decidedAt,
  };
}

function fromCheckpointDoc(doc: CheckpointDoc): Checkpoint {
  return new Checkpoint({
    id: String(doc._id),
    jobId: doc.job_id,
    version: doc.version,
    stepKey: doc.step_key,
    stepName: doc.step_name,
    resumeUrl: doc.resume_url ?? '',
    n8nExecutionId: doc.n8n_execution_id ?? null,
    status: doc.status,
    artifact: fromArtifactDoc(doc.artifact),
    availableActions: doc.available_actions ?? ['approve', 'discard'],
    decision: doc.decision ? fromDecisionDoc(doc.decision) : null,
    createdAt: new Date(doc.created_at),
    decidedAt: doc.decided_at ? new Date(doc.decided_at) : null,
  });
}

export class MongoJobRepository implements JobRepository {
  private readonly col: Collection<JobDoc>;

  constructor(db: Db) {
    this.col = db.collection<JobDoc>('jobs');
  }

  async list(filter: ListJobsFilter): Promise<Job[]> {
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;
    if (filter.unassignedOnly) {
      query.$or = [{ project_id: null }, { project_id: { $exists: false } }];
    } else if (filter.projectId) {
      query.project_id = filter.projectId;
    }

    const docs = await this.col.find(query).sort({ created_at: -1 }).limit(filter.limit).toArray();
    return docs.map(fromJobDoc);
  }

  async findById(id: string): Promise<Job | null> {
    const doc = await this.col.findOne({ _id: id });
    return doc ? fromJobDoc(doc) : null;
  }

  async findByParentJobId(parentJobId: string, limit = 50): Promise<Job[]> {
    const docs = await this.col
      .find({ parent_job_id: parentJobId })
      .sort({ created_at: -1 })
      .limit(limit)
      .toArray();
    return docs.map(fromJobDoc);
  }

  async getStats(): Promise<JobStats> {
    const rows = await this.col
      .aggregate<{ _id: JobStatus; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ])
      .toArray();

    const stats: JobStats = {
      total: 0,
      queued: 0,
      running: 0,
      waitingReview: 0,
      completed: 0,
      discarded: 0,
      failed: 0,
    };

    for (const row of rows) {
      stats.total += row.count;
      switch (row._id) {
        case 'queued':
          stats.queued = row.count;
          break;
        case 'running':
          stats.running = row.count;
          break;
        case 'waiting_review':
          stats.waitingReview = row.count;
          break;
        case 'completed':
          stats.completed = row.count;
          break;
        case 'discarded':
          stats.discarded = row.count;
          break;
        case 'failed':
          stats.failed = row.count;
          break;
      }
    }

    return stats;
  }

  async insert(job: Job): Promise<void> {
    await this.col.insertOne(toJobDoc(job));
  }

  async update(job: Job): Promise<void> {
    const { _id, ...rest } = toJobDoc(job);
    await this.col.updateOne({ _id }, { $set: rest });
  }

  async deleteById(id: string): Promise<void> {
    await this.col.deleteOne({ _id: id });
  }

  async claimNextQueued(now: Date): Promise<Job | null> {
    const doc = await this.col.findOneAndUpdate(
      {
        status: 'queued',
        'inputs._scheduled_dispatch.webhook_url': { $exists: true },
      },
      {
        $set: {
          status: 'running',
          error_message: null,
          updated_at: now,
        },
      },
      {
        sort: { created_at: 1 },
        returnDocument: 'after',
      },
    );
    return doc ? fromJobDoc(doc) : null;
  }

  async clearProjectId(projectId: string, now: Date): Promise<void> {
    await this.col.updateMany(
      { project_id: projectId },
      { $set: { project_id: null, updated_at: now } },
    );
  }

  async assignProjectBulk(
    jobIds: string[],
    projectId: string | null,
    now: Date,
  ): Promise<number> {
    if (jobIds.length === 0) return 0;
    const res = await this.col.updateMany(
      { _id: { $in: jobIds } },
      { $set: { project_id: projectId, updated_at: now } },
    );
    return res.matchedCount;
  }
}

export class MongoProjectRepository implements ProjectRepository {
  private readonly col: Collection<ProjectDoc>;

  constructor(db: Db) {
    this.col = db.collection<ProjectDoc>('projects');
  }

  async list(): Promise<Project[]> {
    const docs = await this.col.find({}).sort({ created_at: -1 }).toArray();
    return docs.map(fromProjectDoc);
  }

  async findById(id: string): Promise<Project | null> {
    const doc = await this.col.findOne({ _id: id });
    return doc ? fromProjectDoc(doc) : null;
  }

  async findByNormalizedName(normalizedName: string): Promise<Project | null> {
    const doc = await this.col.findOne({ normalized_name: normalizedName });
    return doc ? fromProjectDoc(doc) : null;
  }

  async insert(project: Project): Promise<void> {
    await this.col.insertOne(toProjectDoc(project));
  }

  async update(project: Project): Promise<void> {
    const { _id, ...rest } = toProjectDoc(project);
    await this.col.updateOne({ _id }, { $set: rest });
  }

  async delete(id: string): Promise<void> {
    await this.col.deleteOne({ _id: id });
  }
}

export class MongoCheckpointRepository implements CheckpointRepository {
  private readonly col: Collection<CheckpointDoc>;

  constructor(db: Db) {
    this.col = db.collection<CheckpointDoc>('checkpoints');
  }

  async findByIdAndJobId(checkpointId: string, jobId: string): Promise<Checkpoint | null> {
    const doc = await this.col.findOne({ _id: checkpointId, job_id: jobId });
    return doc ? fromCheckpointDoc(doc) : null;
  }

  async findByJobId(jobId: string, limit = 100): Promise<Checkpoint[]> {
    const docs = await this.col
      .find({ job_id: jobId })
      .sort({ version: -1 })
      .limit(limit)
      .toArray();
    return docs.map(fromCheckpointDoc);
  }

  async findLatestByJobId(jobId: string): Promise<Checkpoint | null> {
    const doc = await this.col.findOne({ job_id: jobId }, { sort: { version: -1 } });
    return doc ? fromCheckpointDoc(doc) : null;
  }

  async countByJobId(jobId: string): Promise<number> {
    return this.col.countDocuments({ job_id: jobId });
  }

  async expirePendingByJobId(jobId: string, now: Date): Promise<void> {
    await this.col.updateMany(
      { job_id: jobId, status: 'pending' },
      { $set: { status: 'expired', decided_at: now } },
    );
  }

  async deleteByJobId(jobId: string): Promise<void> {
    await this.col.deleteMany({ job_id: jobId });
  }

  async insert(checkpoint: Checkpoint): Promise<void> {
    await this.col.insertOne(toCheckpointDoc(checkpoint));
  }

  async update(checkpoint: Checkpoint): Promise<void> {
    const { _id, ...rest } = toCheckpointDoc(checkpoint);
    await this.col.updateOne({ _id }, { $set: rest });
  }
}

const SETTINGS_DOC_ID = 'default';

export class MongoSettingsRepository implements SettingsRepository {
  private readonly col: Collection<SettingsDoc>;

  constructor(db: Db) {
    this.col = db.collection<SettingsDoc>('settings');
  }

  async getStored(): Promise<Partial<RuntimeSettings> | null> {
    const doc = await this.col.findOne({ _id: SETTINGS_DOC_ID });
    if (!doc) return null;
    return {
      n8nBaseUrl: doc.n8n_base_url,
      n8nPublicUrl: doc.n8n_public_url,
      n8nApiKey: doc.n8n_api_key,
      webhookSecret: doc.webhook_secret,
      callbackBaseUrl: doc.callback_base_url,
      updatedAt: doc.updated_at ? new Date(doc.updated_at) : null,
    };
  }

  async save(settings: RuntimeSettings): Promise<void> {
    await this.col.updateOne(
      { _id: SETTINGS_DOC_ID },
      {
        $set: {
          n8n_base_url: settings.n8nBaseUrl,
          n8n_public_url: settings.n8nPublicUrl,
          n8n_api_key: settings.n8nApiKey,
          webhook_secret: settings.webhookSecret,
          callback_base_url: settings.callbackBaseUrl,
          updated_at: settings.updatedAt,
        },
      },
      { upsert: true },
    );
  }
}
