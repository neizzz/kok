import type { FastifyInstance } from 'fastify';
import { createHttpServer } from './adapters/http/createServer.js';
import type {
  BlueprintRepository,
  CheckpointRepository,
  JobRepository,
  SettingsRepository,
} from './application/ports/repositories.js';
import type { Clock, IdGenerator } from './application/ports/system.js';
import type { StarterTemplateSource } from './application/ports/templateSource.js';
import type { WorkflowEngineGateway } from './application/ports/workflowEngine.js';
import { BlueprintUseCases } from './application/useCases/blueprints.js';
import {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from './application/useCases/jobs.js';
import { SettingsUseCases } from './application/useCases/settings.js';
import type { RuntimeSettingsDefaults } from './domain/entities/settings.js';
import type { AppConfig } from './infrastructure/config.js';
import { FileStarterTemplateSource } from './infrastructure/filesystem/FileStarterTemplateSource.js';
import { MongoConnection } from './infrastructure/mongo/connection.js';
import {
  MongoBlueprintRepository,
  MongoCheckpointRepository,
  MongoJobRepository,
  MongoSettingsRepository,
} from './infrastructure/mongo/repositories.js';
import { N8nHttpGateway } from './infrastructure/n8n/N8nHttpGateway.js';
import { CryptoIdGenerator, SystemClock } from './infrastructure/system.js';

export interface ContainerDependencies {
  corsOrigins: string[];
  settingsDefaults: RuntimeSettingsDefaults;
  blueprintRepo: BlueprintRepository;
  jobRepo: JobRepository;
  checkpointRepo: CheckpointRepository;
  settingsRepo: SettingsRepository;
  workflowEngine: WorkflowEngineGateway;
  templateSource: StarterTemplateSource;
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
  };
}

export async function buildApplication(deps: ContainerDependencies): Promise<ApplicationContainer> {
  const clock = deps.clock ?? new SystemClock();
  const idGen = deps.idGen ?? new CryptoIdGenerator();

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

  const server = await createHttpServer({
    corsOrigins: deps.corsOrigins,
    blueprints,
    jobQueries,
    jobExecution,
    jobHitl,
    settings,
  });

  return {
    server,
    useCases: {
      blueprints,
      jobQueries,
      jobExecution,
      jobHitl,
      settings,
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
    workflowEngine: new N8nHttpGateway(),
    templateSource: new FileStarterTemplateSource(config.n8nTemplatesDir),
  });

  return {
    app,
    close: async () => {
      await app.server.close();
      await mongo.close();
    },
  };
}
