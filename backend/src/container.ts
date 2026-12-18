import type { FastifyInstance } from 'fastify';
import { createHttpServer } from './adapters/http/createServer.js';
import type {
  BlueprintRepository,
  CheckpointRepository,
  JobRepository,
  ScheduleRepository,
  SettingsRepository,
} from './application/ports/repositories.js';
import type { CronCalculator } from './application/ports/scheduler.js';
import type { Clock, IdGenerator } from './application/ports/system.js';
import type { StarterTemplateSource } from './application/ports/templateSource.js';
import type { WorkflowEngineGateway } from './application/ports/workflowEngine.js';
import { BlueprintUseCases } from './application/useCases/blueprints.js';
import {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from './application/useCases/jobs.js';
import {
  RunDueSchedulesUseCase,
  ScheduleUseCases,
} from './application/useCases/schedules.js';
import { SettingsUseCases } from './application/useCases/settings.js';
import type { RuntimeSettingsDefaults } from './domain/entities/settings.js';
import type { AppConfig } from './infrastructure/config.js';
import { FileStarterTemplateSource } from './infrastructure/filesystem/FileStarterTemplateSource.js';
import { MongoConnection } from './infrastructure/mongo/connection.js';
import {
  MongoBlueprintRepository,
  MongoCheckpointRepository,
  MongoJobRepository,
  MongoScheduleRepository,
  MongoSettingsRepository,
} from './infrastructure/mongo/repositories.js';
import { N8nHttpGateway } from './infrastructure/n8n/N8nHttpGateway.js';
import { CronScheduleCalculator } from './infrastructure/scheduler/CronScheduleCalculator.js';
import { PollingScheduleRunner } from './infrastructure/scheduler/PollingScheduleRunner.js';
import { CryptoIdGenerator, SystemClock } from './infrastructure/system.js';

export interface ContainerDependencies {
  corsOrigins: string[];
  settingsDefaults: RuntimeSettingsDefaults;
  blueprintRepo: BlueprintRepository;
  jobRepo: JobRepository;
  checkpointRepo: CheckpointRepository;
  settingsRepo: SettingsRepository;
  scheduleRepo: ScheduleRepository;
  workflowEngine: WorkflowEngineGateway;
  templateSource: StarterTemplateSource;
  cronCalculator?: CronCalculator;
  clock?: Clock;
  idGen?: IdGenerator;
}

export interface ApplicationContainer {
  server: FastifyInstance;
  useCases: {
    blueprints: BlueprintUseCases;
    jobQueries: JobQueryUseCases;
    jobExecution: JobExecutionUseCases;
    jobHitl: JobHitlUseCases;
    settings: SettingsUseCases;
    schedules: ScheduleUseCases;
    runDueSchedules: RunDueSchedulesUseCase;
  };
}

export async function buildApplication(deps: ContainerDependencies): Promise<ApplicationContainer> {
  const clock = deps.clock ?? new SystemClock();
  const idGen = deps.idGen ?? new CryptoIdGenerator();
  const cronCalculator = deps.cronCalculator ?? new CronScheduleCalculator();

  const blueprints = new BlueprintUseCases(
    deps.blueprintRepo,
    deps.workflowEngine,
    clock,
    idGen,
  );
  const jobQueries = new JobQueryUseCases(
    deps.jobRepo,
    deps.checkpointRepo,
    deps.blueprintRepo,
  );
  const jobExecution = new JobExecutionUseCases(
    deps.jobRepo,
    deps.checkpointRepo,
    deps.blueprintRepo,
    deps.workflowEngine,
    clock,
    idGen,
    jobQueries,
  );
  const jobHitl = new JobHitlUseCases(
    deps.jobRepo,
    deps.checkpointRepo,
    deps.workflowEngine,
    clock,
    idGen,
    jobQueries,
  );
  const settings = new SettingsUseCases(
    deps.settingsRepo,
    deps.settingsDefaults,
    deps.workflowEngine,
    deps.templateSource,
    blueprints,
    clock,
  );
  const schedules = new ScheduleUseCases(
    deps.scheduleRepo,
    deps.blueprintRepo,
    cronCalculator,
    jobExecution,
    settings,
    clock,
    idGen,
  );
  const runDueSchedules = new RunDueSchedulesUseCase(
    deps.scheduleRepo,
    cronCalculator,
    jobExecution,
    settings,
    clock,
  );

  const server = await createHttpServer({
    corsOrigins: deps.corsOrigins,
    blueprints,
    jobQueries,
    jobExecution,
    jobHitl,
    settings,
    schedules,
  });

  return {
    server,
    useCases: {
      blueprints,
      jobQueries,
      jobExecution,
      jobHitl,
      settings,
      schedules,
      runDueSchedules,
    },
  };
}

export async function buildProductionApplication(config: AppConfig): Promise<{
  app: ApplicationContainer;
  close: () => Promise<void>;
}> {
  const mongo = new MongoConnection(config.mongodbUri, config.mongodbDb);
  const db = await mongo.connect();

  const app = await buildApplication({
    corsOrigins: config.corsOrigins,
    settingsDefaults: config.settingsDefaults,
    blueprintRepo: new MongoBlueprintRepository(db),
    jobRepo: new MongoJobRepository(db),
    checkpointRepo: new MongoCheckpointRepository(db),
    settingsRepo: new MongoSettingsRepository(db),
    scheduleRepo: new MongoScheduleRepository(db),
    workflowEngine: new N8nHttpGateway(),
    templateSource: new FileStarterTemplateSource(config.n8nTemplatesDir),
  });

  const runner = new PollingScheduleRunner(
    app.useCases.runDueSchedules,
    config.schedulerPollIntervalMs,
  );
  if (config.schedulerEnabled) {
    runner.start();
  }

  return {
    app,
    close: async () => {
      await runner.stop();
      await app.server.close();
      await mongo.close();
    },
  };
}
