import type { FastifyInstance } from 'fastify';
import { createHttpServer } from './adapters/http/createServer.js';
import type {
  CheckpointRepository,
  JobRepository,
  ProjectRepository,
  SettingsRepository,
} from './application/ports/repositories.js';
import type { Clock, IdGenerator } from './application/ports/system.js';
import type { WorkflowEngineGateway } from './application/ports/workflowEngine.js';
import {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from './application/useCases/jobs.js';
import { ProjectUseCases } from './application/useCases/projects.js';
import { SettingsUseCases } from './application/useCases/settings.js';
import type { RuntimeSettingsDefaults } from './domain/entities/settings.js';
import type { AppConfig } from './infrastructure/config.js';
import { MongoConnection } from './infrastructure/mongo/connection.js';
import {
  MongoCheckpointRepository,
  MongoJobRepository,
  MongoProjectRepository,
  MongoSettingsRepository,
} from './infrastructure/mongo/repositories.js';
import { N8nHttpGateway } from './infrastructure/n8n/N8nHttpGateway.js';
import { CryptoIdGenerator, SystemClock } from './infrastructure/system.js';

export interface ContainerDependencies {
  corsOrigins: string[];
  settingsDefaults: RuntimeSettingsDefaults;
  jobRepo: JobRepository;
  checkpointRepo: CheckpointRepository;
  projectRepo: ProjectRepository;
  settingsRepo: SettingsRepository;
  workflowEngine: WorkflowEngineGateway;
  clock?: Clock;
  idGen?: IdGenerator;
}

export interface ApplicationContainer {
  server: FastifyInstance;
  useCases: {
    jobQueries: JobQueryUseCases;
    jobExecution: JobExecutionUseCases;
    jobHitl: JobHitlUseCases;
    projects: ProjectUseCases;
    settings: SettingsUseCases;
  };
}

export async function buildApplication(deps: ContainerDependencies): Promise<ApplicationContainer> {
  const clock = deps.clock ?? new SystemClock();
  const idGen = deps.idGen ?? new CryptoIdGenerator();

  const projects = new ProjectUseCases(deps.projectRepo, deps.jobRepo, clock, idGen);
  const jobQueries = new JobQueryUseCases(deps.jobRepo, deps.checkpointRepo);
  const jobHitl = new JobHitlUseCases(
    deps.jobRepo,
    deps.checkpointRepo,
    projects,
    deps.workflowEngine,
    clock,
    idGen,
    jobQueries,
  );
  const jobExecution = new JobExecutionUseCases(
    deps.jobRepo,
    deps.checkpointRepo,
    deps.projectRepo,
    deps.workflowEngine,
    clock,
    idGen,
    jobQueries,
    jobHitl,
  );
  const settings = new SettingsUseCases(
    deps.settingsRepo,
    deps.settingsDefaults,
    deps.workflowEngine,
    clock,
  );

  const server = await createHttpServer({
    corsOrigins: deps.corsOrigins,
    jobQueries,
    jobExecution,
    jobHitl,
    projects,
    settings,
  });

  return {
    server,
    useCases: {
      jobQueries,
      jobExecution,
      jobHitl,
      projects,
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
    jobRepo: new MongoJobRepository(db),
    checkpointRepo: new MongoCheckpointRepository(db),
    projectRepo: new MongoProjectRepository(db),
    settingsRepo: new MongoSettingsRepository(db),
    workflowEngine: new N8nHttpGateway(),
  });

  return {
    app,
    close: async () => {
      await app.server.close();
      await mongo.close();
    },
  };
}
