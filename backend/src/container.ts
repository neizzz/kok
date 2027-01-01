import type { FastifyInstance } from 'fastify';
import { createHttpServer } from './adapters/http/createServer.js';
import type { AssetFileStorage, AssetRepository } from './application/ports/assets.js';
import type {
  AuthChallengeRepository,
  AuthCryptoPort,
  DeviceSessionRepository,
  PairingCodeRepository,
  TrustedDeviceRepository,
} from './application/ports/auth.js';
import type { HoloboxStudioGateway } from './application/ports/holobox.js';
import type {
  CheckpointRepository,
  JobRepository,
  ProjectRepository,
  SettingsRepository,
} from './application/ports/repositories.js';
import type { Clock, IdGenerator } from './application/ports/system.js';
import type { WorkflowEngineGateway } from './application/ports/workflowEngine.js';
import { AssetUseCases } from './application/useCases/assets.js';
import { AuthUseCases, type ZeroTrustConfig } from './application/useCases/auth.js';
import { HoloboxUseCases } from './application/useCases/holobox.js';
import {
  JobExecutionUseCases,
  JobHitlUseCases,
  JobQueryUseCases,
} from './application/useCases/jobs.js';
import { ProjectUseCases } from './application/useCases/projects.js';
import { SettingsUseCases } from './application/useCases/settings.js';
import type { RuntimeSettingsDefaults } from './domain/entities/settings.js';
import {
  InMemoryAuthChallengeRepository,
  InMemoryDeviceSessionRepository,
  InMemoryPairingCodeRepository,
  InMemoryTrustedDeviceRepository,
} from './infrastructure/auth/inMemoryAuthRepositories.js';
import { NodeAuthCrypto } from './infrastructure/auth/nodeAuthCrypto.js';
import type { AppConfig } from './infrastructure/config.js';
import { HoloboxHttpGateway } from './infrastructure/holobox/HoloboxHttpGateway.js';
import { MongoAssetRepository } from './infrastructure/mongo/assetRepository.js';
import {
  MongoAuthChallengeRepository,
  MongoDeviceSessionRepository,
  MongoPairingCodeRepository,
  MongoTrustedDeviceRepository,
} from './infrastructure/mongo/authRepositories.js';
import { MongoConnection } from './infrastructure/mongo/connection.js';
import {
  MongoCheckpointRepository,
  MongoJobRepository,
  MongoProjectRepository,
  MongoSettingsRepository,
} from './infrastructure/mongo/repositories.js';
import { N8nHttpGateway } from './infrastructure/n8n/N8nHttpGateway.js';
import {
  InMemoryAssetFileStorage,
  InMemoryAssetRepository,
} from './infrastructure/storage/inMemoryAssetStorage.js';
import { LocalAssetFileStorage } from './infrastructure/storage/localAssetFileStorage.js';
import { CryptoIdGenerator, SystemClock } from './infrastructure/system.js';

export interface ContainerDependencies {
  corsOrigins: string[];
  settingsDefaults: RuntimeSettingsDefaults;
  zeroTrust?: ZeroTrustConfig;
  jobRepo: JobRepository;
  checkpointRepo: CheckpointRepository;
  projectRepo: ProjectRepository;
  assetRepo?: AssetRepository;
  assetFileStorage?: AssetFileStorage;
  holoboxGateway?: HoloboxStudioGateway;
  settingsRepo: SettingsRepository;
  deviceRepo?: TrustedDeviceRepository;
  sessionRepo?: DeviceSessionRepository;
  pairingCodeRepo?: PairingCodeRepository;
  challengeRepo?: AuthChallengeRepository;
  authCrypto?: AuthCryptoPort;
  workflowEngine: WorkflowEngineGateway;
  clock?: Clock;
  idGen?: IdGenerator;
}

export interface ApplicationContainer {
  server: FastifyInstance;
  useCases: {
    assets: AssetUseCases;
    auth: AuthUseCases;
    holobox: HoloboxUseCases;
    jobQueries: JobQueryUseCases;
    jobExecution: JobExecutionUseCases;
    jobHitl: JobHitlUseCases;
    projects: ProjectUseCases;
    settings: SettingsUseCases;
  };
}

const DEFAULT_ZERO_TRUST_CONFIG: ZeroTrustConfig = {
  enabled: true,
  allowLocalBypass: true,
  bootstrapCode: '',
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
  pairingCodeTtlMs: 10 * 60 * 1000,
  challengeTtlMs: 2 * 60 * 1000,
};

export async function buildApplication(deps: ContainerDependencies): Promise<ApplicationContainer> {
  const clock = deps.clock ?? new SystemClock();
  const idGen = deps.idGen ?? new CryptoIdGenerator();

  const auth = new AuthUseCases(
    deps.zeroTrust ?? DEFAULT_ZERO_TRUST_CONFIG,
    deps.deviceRepo ?? new InMemoryTrustedDeviceRepository(),
    deps.sessionRepo ?? new InMemoryDeviceSessionRepository(),
    deps.pairingCodeRepo ?? new InMemoryPairingCodeRepository(),
    deps.challengeRepo ?? new InMemoryAuthChallengeRepository(),
    deps.authCrypto ?? new NodeAuthCrypto(),
    clock,
    idGen,
  );
  const assetRepo = deps.assetRepo ?? new InMemoryAssetRepository();
  const assetFileStorage = deps.assetFileStorage ?? new InMemoryAssetFileStorage();
  const assets = new AssetUseCases(assetRepo, assetFileStorage, clock, idGen);
  const holobox = new HoloboxUseCases(
    assetRepo,
    assetFileStorage,
    deps.holoboxGateway ??
      new HoloboxHttpGateway({ baseUrl: 'http://127.0.0.1:4100' }),
    clock,
    idGen,
  );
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
    assets,
    auth,
    holobox,
    jobQueries,
    jobExecution,
    jobHitl,
    projects,
    settings,
  });

  return {
    server,
    useCases: {
      assets,
      auth,
      holobox,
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
    zeroTrust: config.zeroTrust,
    jobRepo: new MongoJobRepository(db),
    checkpointRepo: new MongoCheckpointRepository(db),
    projectRepo: new MongoProjectRepository(db),
    assetRepo: new MongoAssetRepository(db),
    assetFileStorage: new LocalAssetFileStorage({
      baseDir: config.assetStorageDir,
      vrmFilesBaseUrls: config.assetSourceBaseUrls,
    }),
    holoboxGateway: new HoloboxHttpGateway({
      baseUrl: config.holoboxApiBaseUrl,
      apiToken: config.holoboxApiToken,
    }),
    settingsRepo: new MongoSettingsRepository(db),
    deviceRepo: new MongoTrustedDeviceRepository(db),
    sessionRepo: new MongoDeviceSessionRepository(db),
    pairingCodeRepo: new MongoPairingCodeRepository(db),
    challengeRepo: new MongoAuthChallengeRepository(db),
    authCrypto: new NodeAuthCrypto(),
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
