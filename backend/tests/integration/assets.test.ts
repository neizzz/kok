import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApplication, type ApplicationContainer } from '../../src/container.js';
import { N8nHttpGateway } from '../../src/infrastructure/n8n/N8nHttpGateway.js';
import { LocalAssetFileStorage } from '../../src/infrastructure/storage/localAssetFileStorage.js';
import {
  InMemoryAssetFileStorage,
  InMemoryAssetRepository,
  InMemoryCheckpointRepository,
  InMemoryJobRepository,
  InMemoryProjectRepository,
  InMemorySettingsRepository,
} from '../fakes/inMemoryRepositories.js';

describe('Permanent Content Asset API & File Mirroring', () => {
  let app: ApplicationContainer;
  let fileStorage: InMemoryAssetFileStorage;

  beforeEach(async () => {
    fileStorage = new InMemoryAssetFileStorage();
    app = await buildApplication({
      corsOrigins: ['http://localhost:24100'],
      settingsDefaults: {
        n8nBaseUrl: 'http://n8n:5678',
        n8nPublicUrl: 'http://localhost:5678',
        n8nApiKey: 'test-key',
        webhookSecret: 'test-secret',
        callbackBaseUrl: 'http://backend:8000',
      },
      jobRepo: new InMemoryJobRepository(),
      checkpointRepo: new InMemoryCheckpointRepository(),
      projectRepo: new InMemoryProjectRepository(),
      assetRepo: new InMemoryAssetRepository(),
      assetFileStorage: fileStorage,
      settingsRepo: new InMemorySettingsRepository(),
      workflowEngine: new N8nHttpGateway(async () => new Response('{}', { status: 200 })),
    });
  });

  it('creates persona profile, mirrors voice & illustration, merges VRM, and serves ranged binary files', async () => {
    const createResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'persona_profile',
        name: '하늘',
        tags: ['Holobox', '신규페르소나'],
        source_job_id: 'job-illust-1',
        persona: {
          persona_id: 'haneul',
          persona_name: '하늘',
          base_theme: 'vivi',
          voice: { url: '/vrm-files/haneul/voice.wav', label: '데뷔 보이스' },
          voice_meta: { voice: 'F1+F3', tts_engine: 'supertonic', speed: 1.0 },
          illustration: { url: '/vrm-files/haneul/variant_2.png', label: '시안 #2' },
        },
      },
    });

    expect(createResp.statusCode).toBe(201);
    const created = createResp.json() as {
      id: string;
      project_key: string;
      kind: string;
      thumbnail_url: string;
      source_job_ids: string[];
      data: {
        persona: {
          vrm: { url: string; mirrored: boolean } | null;
          voice: { url: string; mirrored: boolean; storage_key: string } | null;
          illustration: { url: string; mirrored: boolean } | null;
        };
      };
    };

    expect(created.project_key).toBe('holobox');
    expect(created.kind).toBe('persona_profile');
    expect(created.source_job_ids).toEqual(['job-illust-1']);
    expect(created.data.persona.voice?.mirrored).toBe(true);
    expect(created.data.persona.voice?.url).toMatch(/^\/api\/assets\/files\//);
    expect(created.data.persona.illustration?.mirrored).toBe(true);
    expect(created.thumbnail_url).toBe(created.data.persona.illustration?.url);

    // Serve mirrored voice binary with HTTP Range support
    const fullFileResp = await app.server.inject({
      method: 'GET',
      url: created.data.persona.voice!.url,
    });
    expect(fullFileResp.statusCode).toBe(200);
    expect(fullFileResp.body).toContain('mirrored:/vrm-files/haneul/voice.wav');

    const rangeResp = await app.server.inject({
      method: 'GET',
      url: created.data.persona.voice!.url,
      headers: { range: 'bytes=0-7' },
    });
    expect(rangeResp.statusCode).toBe(206);
    expect(rangeResp.headers['content-range']).toMatch(/^bytes 0-7\//);
    expect(rangeResp.body).toBe('mirrored');

    // Merge VRM from a separate VRM generation job into the same Persona Profile
    const mergeResp = await app.server.inject({
      method: 'POST',
      url: `/api/assets/${created.id}/merge-persona`,
      payload: {
        source_job_id: 'job-vrm-2',
        vrm: { url: '/vrm-files/haneul/haneul.vrm', label: '하늘 VRM' },
        expressions_count: 15,
        spring_bones_count: 10,
      },
    });
    expect(mergeResp.statusCode).toBe(200);
    const merged = mergeResp.json() as typeof created;
    expect(merged.source_job_ids).toEqual(['job-illust-1', 'job-vrm-2']);
    expect(merged.data.persona.vrm?.mirrored).toBe(true);
    expect(merged.data.persona.vrm?.url).toMatch(/^\/api\/assets\/files\//);
    expect(merged.data.persona.voice?.mirrored).toBe(true);
    expect(merged.data.persona.illustration?.mirrored).toBe(true);

    // Delete asset cleans up DB and files
    const delResp = await app.server.inject({
      method: 'DELETE',
      url: `/api/assets/${created.id}`,
    });
    expect(delResp.statusCode).toBe(204);

    const afterDelFile = await app.server.inject({
      method: 'GET',
      url: created.data.persona.voice!.url,
    });
    expect(afterDelFile.statusCode).toBe(404);
  });

  it('stores shorts rig and camera direction assets and falls back cleanly on mirror failure', async () => {
    fileStorage.failMirrorForUrls.add('/vrm-files/offline/broken.vrma');

    const rigResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'shorts_rig',
        name: '챌린지 댄스 #1',
        rig: {
          vrma: { url: '/vrm-files/offline/broken.vrma' },
          audio: { url: '/vrm-files/rig-1/audio.mp3' },
          estimated_bpm: 128,
          duration_sec: 14.5,
        },
      },
    });
    expect(rigResp.statusCode).toBe(201);
    const rig = rigResp.json() as {
      data: {
        rig: {
          vrma: { url: string; mirrored: boolean; mirror_error: string | null };
          audio: { url: string; mirrored: boolean };
        };
      };
    };
    expect(rig.data.rig.vrma.mirrored).toBe(false);
    expect(rig.data.rig.vrma.url).toBe('/vrm-files/offline/broken.vrma');
    expect(rig.data.rig.vrma.mirror_error).toBeTruthy();
    expect(rig.data.rig.audio.mirrored).toBe(true);

    const camResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'camera_direction',
        name: '네온 콘서트 8컷',
        camera: {
          base_theme: 'bongpro',
          camera_timeline: {
            loop: true,
            cues: [
              { at: 0, duration: 4, preset: 'front-full' },
              { at: 4, duration: 4, preset: 'orbit-right' },
            ],
          },
          stage_spec: { particles: 'sparkles', strobeBpm: 128 },
          backdrop: { url: '/vrm-files/stage-1/backdrop.png' },
        },
      },
    });
    expect(camResp.statusCode).toBe(201);

    const listCamResp = await app.server.inject({
      method: 'GET',
      url: '/api/assets?project_key=holobox&kind=camera_direction',
    });
    expect(listCamResp.statusCode).toBe(200);
    const camList = listCamResp.json() as Array<{ name: string; data: { camera: { cue_count: number } } }>;
    expect(camList).toHaveLength(1);
    expect(camList[0]?.name).toBe('네온 콘서트 8컷');
    expect(camList[0]?.data.camera.cue_count).toBe(2);
  });
});

describe('LocalAssetFileStorage disk persistence & safety', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'kok-assets-test-'));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it('mirrors /vrm-files URLs to disk, reads ranges, blocks traversal, and deletes directories', async () => {
    const sampleBytes = Buffer.from('GLTF-VRM-BINARY-PAYLOAD-1234567890');
    const storage = new LocalAssetFileStorage({
      baseDir: tmpDir,
      vrmFilesBaseUrls: ['http://mock-pipeline:8190/files'],
      fetchImpl: async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === 'http://mock-pipeline:8190/files/run-1/avatar.vrm') {
          return new Response(sampleBytes, {
            status: 200,
            headers: { 'content-type': 'model/gltf-binary' },
          });
        }
        return new Response('Not found', { status: 404 });
      },
    });

    const mirrored = await storage.mirrorFromUrl({
      assetId: 'asset_1',
      slot: 'vrm',
      sourceUrl: '/vrm-files/run-1/avatar.vrm',
    });

    expect(mirrored.mirrored).toBe(true);
    expect(mirrored.storageKey).toBe('asset_1/vrm-avatar.vrm');
    expect(mirrored.url).toBe('/api/assets/files/asset_1/vrm-avatar.vrm');
    expect(mirrored.sizeBytes).toBe(sampleBytes.byteLength);

    // Partial read
    const read = await storage.readFile('asset_1/vrm-avatar.vrm', { start: 5, end: 7 });
    expect(read).not.toBeNull();
    const chunks: Buffer[] = [];
    for await (const chunk of read!.stream) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString('utf8')).toBe('VRM');

    // Path traversal blocked
    expect(await storage.readFile('../etc/passwd')).toBeNull();
    expect(await storage.readFile('asset_1/../../secret')).toBeNull();

    // Missing URL falls back gracefully
    const failed = await storage.mirrorFromUrl({
      assetId: 'asset_1',
      slot: 'vrma',
      sourceUrl: '/vrm-files/missing/dance.vrma',
    });
    expect(failed.mirrored).toBe(false);
    expect(failed.url).toBe('/vrm-files/missing/dance.vrma');

    // Cleanup directory
    await storage.deleteAssetDirectory('asset_1');
    expect(await storage.readFile('asset_1/vrm-avatar.vrm')).toBeNull();
  });
});
