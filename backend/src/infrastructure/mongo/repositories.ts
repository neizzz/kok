import type { Collection, Db } from 'mongodb';
import type {
  BlueprintRepository,
  CheckpointRepository,
  JobRepository,
  ListJobsFilter,
  ListSchedulesFilter,
  ScheduleRepository,
  SettingsRepository,
} from '../../application/ports/repositories.js';
import type { Artifact, MediaItem } from '../../domain/entities/artifact.js';
import {
  Blueprint,
  type FollowUpActionDef,
  type InputFieldDef,
} from '../../domain/entities/blueprint.js';
import {
  Checkpoint,
  type CheckpointStatus,
  type Decision,
  type DecisionAction,
} from '../../domain/entities/checkpoint.js';
import { Job, type JobStats, type JobStatus } from '../../domain/entities/job.js';
import {
  Schedule,
  type ScheduleStatus,
  type ScheduleType,
} from '../../domain/entities/schedule.js';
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

interface InputFieldDoc {
  key: string;
  label: string;
  type: InputFieldDef['type'];
  required: boolean;
  placeholder: string;
  default_value: unknown;
  options: string[];
}

interface FollowUpActionDoc {
  id: string;
  label: string;
  description: string;
  n8n_workflow_id: string | null;
  webhook_url: string;
}

interface BlueprintDoc {
  _id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  n8n_workflow_id: string | null;
  n8n_workflow_name: string | null;
  trigger_webhook_url: string;
  input_schema: InputFieldDoc[];
  follow_up_actions: FollowUpActionDoc[];
  created_at: Date;
  updated_at: Date;
}

interface JobDoc {
  _id: string;
  blueprint_id: string;
  blueprint_name: string;
  parent_job_id: string | null;
  trigger_action_label: string | null;
  title: string;
  status: JobStatus;
  inputs: Record<string, unknown>;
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

function toBlueprintDoc(bp: Blueprint): BlueprintDoc {
  return {
    _id: bp.id,
    name: bp.name,
    slug: bp.slug,
    description: bp.description,
    category: bp.category,
    n8n_workflow_id: bp.n8nWorkflowId,
    n8n_workflow_name: bp.n8nWorkflowName,
    trigger_webhook_url: bp.triggerWebhookUrl,
    input_schema: bp.inputSchema.map((f) => ({
      key: f.key,
      label: f.label,
      type: f.type,
      required: f.required,
      placeholder: f.placeholder,
      default_value: f.defaultValue,
      options: f.options,
    })),
    follow_up_actions: bp.followUpActions.map((a) => ({
      id: a.id,
      label: a.label,
      description: a.description,
      n8n_workflow_id: a.n8nWorkflowId,
      webhook_url: a.webhookUrl,
    })),
    created_at: bp.createdAt,
    updated_at: bp.updatedAt,
  };
}

function fromBlueprintDoc(doc: BlueprintDoc): Blueprint {
  return new Blueprint({
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description ?? '',
    category: doc.category ?? 'general',
    n8nWorkflowId: doc.n8n_workflow_id ?? null,
    n8nWorkflowName: doc.n8n_workflow_name ?? null,
    triggerWebhookUrl: doc.trigger_webhook_url,
    inputSchema: (doc.input_schema ?? []).map((f) => ({
      key: f.key,
      label: f.label,
      type: f.type ?? 'text',
      required: f.required ?? true,
      placeholder: f.placeholder ?? '',
      defaultValue: f.default_value ?? null,
      options: f.options ?? [],
    })),
    followUpActions: (doc.follow_up_actions ?? []).map((a) => ({
      id: a.id,
      label: a.label,
      description: a.description ?? '',
      n8nWorkflowId: a.n8n_workflow_id ?? null,
      webhookUrl: a.webhook_url,
    })),
    createdAt: new Date(doc.created_at),
    updatedAt: new Date(doc.updated_at),
  });
}

function toJobDoc(job: Job): JobDoc {
  return {
    _id: job.id,
    blueprint_id: job.blueprintId,
    blueprint_name: job.blueprintName,
    parent_job_id: job.parentJobId,
    trigger_action_label: job.triggerActionLabel,
    title: job.title,
    status: job.status,
    inputs: job.inputs,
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
    blueprintId: doc.blueprint_id,
    blueprintName: doc.blueprint_name,
    parentJobId: doc.parent_job_id ?? null,
    triggerActionLabel: doc.trigger_action_label ?? null,
    title: doc.title,
    status: doc.status,
    inputs: doc.inputs ?? {},
    n8nExecutionId: doc.n8n_execution_id ?? null,
    currentCheckpointId: doc.current_checkpoint_id ?? null,
    finalArtifact: doc.final_artifact ? fromArtifactDoc(doc.final_artifact) : null,
    errorMessage: doc.error_message ?? null,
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
    resumeUrl: doc.resume_url,
    n8nExecutionId: doc.n8n_execution_id ?? null,
    status: doc.status,
    artifact: fromArtifactDoc(doc.artifact),
    availableActions: doc.available_actions ?? ['approve', 'revise', 'discard'],
    decision: doc.decision ? fromDecisionDoc(doc.decision) : null,
    createdAt: new Date(doc.created_at),
    decidedAt: doc.decided_at ? new Date(doc.decided_at) : null,
  });
}

export class MongoBlueprintRepository implements BlueprintRepository {
  private readonly col: Collection<BlueprintDoc>;

  constructor(db: Db) {
    this.col = db.collection<BlueprintDoc>('blueprints');
  }

  async list(limit = 200): Promise<Blueprint[]> {
    const docs = await this.col.find({}).sort({ created_at: -1 }).limit(limit).toArray();
    return docs.map(fromBlueprintDoc);
  }

  async findById(id: string): Promise<Blueprint | null> {
    const doc = await this.col.findOne({ _id: id });
    return doc ? fromBlueprintDoc(doc) : null;
  }

  async findBySlug(slug: string): Promise<Blueprint | null> {
    const doc = await this.col.findOne({ slug });
    return doc ? fromBlueprintDoc(doc) : null;
  }

  async insert(blueprint: Blueprint): Promise<void> {
    await this.col.insertOne(toBlueprintDoc(blueprint));
  }

  async update(blueprint: Blueprint): Promise<void> {
    const { _id, ...rest } = toBlueprintDoc(blueprint);
    await this.col.updateOne({ _id }, { $set: rest });
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.col.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }
}

export class MongoJobRepository implements JobRepository {
  private readonly col: Collection<JobDoc>;

  constructor(db: Db) {
    this.col = db.collection<JobDoc>('jobs');
  }

  async list(filter: ListJobsFilter): Promise<Job[]> {
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;
    if (filter.blueprintId) query.blueprint_id = filter.blueprintId;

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

interface ScheduleDoc {
  _id: string;
  blueprint_id: string;
  blueprint_name: string;
  title: string | null;
  inputs: Record<string, unknown>;
  schedule_type: ScheduleType;
  run_at: Date | null;
  cron_expr: string | null;
  timezone: string;
  status: ScheduleStatus;
  next_run_at: Date | null;
  last_run_at: Date | null;
  last_job_id: string | null;
  run_count: number;
  last_error: string | null;
  locked_until: Date | null;
  created_at: Date;
  updated_at: Date;
}

function toScheduleDoc(schedule: Schedule): ScheduleDoc {
  return {
    _id: schedule.id,
    blueprint_id: schedule.blueprintId,
    blueprint_name: schedule.blueprintName,
    title: schedule.title,
    inputs: schedule.inputs,
    schedule_type: schedule.scheduleType,
    run_at: schedule.runAt,
    cron_expr: schedule.cronExpr,
    timezone: schedule.timezone,
    status: schedule.status,
    next_run_at: schedule.nextRunAt,
    last_run_at: schedule.lastRunAt,
    last_job_id: schedule.lastJobId,
    run_count: schedule.runCount,
    last_error: schedule.lastError,
    locked_until: schedule.lockedUntil,
    created_at: schedule.createdAt,
    updated_at: schedule.updatedAt,
  };
}

function fromScheduleDoc(doc: ScheduleDoc): Schedule {
  return new Schedule({
    id: String(doc._id),
    blueprintId: doc.blueprint_id,
    blueprintName: doc.blueprint_name,
    title: doc.title ?? null,
    inputs: doc.inputs ?? {},
    scheduleType: doc.schedule_type,
    runAt: doc.run_at ? new Date(doc.run_at) : null,
    cronExpr: doc.cron_expr ?? null,
    timezone: doc.timezone ?? 'Asia/Seoul',
    status: doc.status,
    nextRunAt: doc.next_run_at ? new Date(doc.next_run_at) : null,
    lastRunAt: doc.last_run_at ? new Date(doc.last_run_at) : null,
    lastJobId: doc.last_job_id ?? null,
    runCount: doc.run_count ?? 0,
    lastError: doc.last_error ?? null,
    lockedUntil: doc.locked_until ? new Date(doc.locked_until) : null,
    createdAt: new Date(doc.created_at),
    updatedAt: new Date(doc.updated_at),
  });
}

export class MongoScheduleRepository implements ScheduleRepository {
  private readonly col: Collection<ScheduleDoc>;

  constructor(db: Db) {
    this.col = db.collection<ScheduleDoc>('schedules');
  }

  async list(filter: ListSchedulesFilter): Promise<Schedule[]> {
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;
    if (filter.blueprintId) query.blueprint_id = filter.blueprintId;

    const docs = await this.col
      .find(query)
      .sort({ created_at: -1 })
      .limit(filter.limit)
      .toArray();
    return docs.map(fromScheduleDoc);
  }

  async findById(id: string): Promise<Schedule | null> {
    const doc = await this.col.findOne({ _id: id });
    return doc ? fromScheduleDoc(doc) : null;
  }

  async insert(schedule: Schedule): Promise<void> {
    await this.col.insertOne(toScheduleDoc(schedule));
  }

  async update(schedule: Schedule): Promise<void> {
    const { _id, ...rest } = toScheduleDoc(schedule);
    await this.col.updateOne({ _id }, { $set: rest });
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.col.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }

  async claimNextDue(now: Date, lockUntil: Date): Promise<Schedule | null> {
    const doc = await this.col.findOneAndUpdate(
      {
        status: 'active',
        next_run_at: { $lte: now },
        $or: [{ locked_until: null }, { locked_until: { $lte: now } }],
      },
      {
        $set: { locked_until: lockUntil },
      },
      {
        sort: { next_run_at: 1 },
        returnDocument: 'after',
      },
    );
    return doc ? fromScheduleDoc(doc) : null;
  }
}
