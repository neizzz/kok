import { beforeEach, describe, expect, it } from 'vitest';
import { buildApplication, type ApplicationContainer } from '../../src/container.js';
import { HoloboxHttpGateway } from '../../src/infrastructure/holobox/HoloboxHttpGateway.js';
import { N8nHttpGateway } from '../../src/infrastructure/n8n/N8nHttpGateway.js';
import {
  InMemoryAssetFileStorage,
  InMemoryAssetRepository,
  InMemoryCheckpointRepository,
  InMemoryJobRepository,
  InMemoryProjectRepository,
  InMemorySettingsRepository,
} from '../fakes/inMemoryRepositories.js';

interface CapturedRequest {
  url: string;
  method: string;
  authHeader: string | null;
  manifest: Record<string, unknown> | null;
  fileFields: string[];
}

describe('Holobox Studio API Integration (Granular Assets -> Persona & Reaction Apply)', () => {
  let app: ApplicationContainer;
  let captured: CapturedRequest[];
  let simulateOffline: boolean;

  beforeEach(async () => {
    captured = [];
    simulateOffline = false;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';
      const headers = new Headers(init?.headers);
      const authHeader = headers.get('authorization');

      if (simulateOffline) {
        throw new Error('ECONNREFUSED 127.0.0.1:4100');
      }

      if (url.endsWith('/api/studio/health') && method === 'GET') {
        return new Response(
          JSON.stringify({ ok: true, version: '1.2.0', message: 'Holobox Studio ready' }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (url.endsWith('/api/studio/personas') && method === 'GET') {
        return new Response(
          JSON.stringify({
            personas: [
              {
                id: 'vivi',
                name: '비비',
                base_theme: 'vivi',
                has_vrm: true,
                has_voice: true,
                has_prompt: true,
                reactions_count: 2,
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (url.includes('/reactions') && method === 'GET') {
        return new Response(
          JSON.stringify({
            reactions: [
              {
                id: 'sc-dance',
                name: '슈퍼챗 댄스',
                trigger_type: 'superchat',
                min_superchat_krw: 10000,
                has_vrma: true,
                has_audio: true,
                has_backdrop: true,
                has_camera_timeline: true,
                has_stage_spec: true,
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (method === 'PUT' && init?.body instanceof FormData) {
        const rawManifest = init.body.get('manifest');
        const manifest =
          typeof rawManifest === 'string'
            ? (JSON.parse(rawManifest) as Record<string, unknown>)
            : null;
        const fileFields: string[] = [];
        for (const [key, value] of init.body.entries()) {
          if (key !== 'manifest' && value instanceof Blob) {
            fileFields.push(key);
          }
        }
        captured.push({ url, method, authHeader, manifest, fileFields });

        if (url.includes('/reactions/')) {
          return new Response(
            JSON.stringify({
              applied: true,
              uploaded_files: fileFields,
              activated: Boolean(manifest?.activate_now),
              message: '리액션 적용 완료',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }

        return new Response(
          JSON.stringify({
            applied: true,
            profile_path: `personas/${manifest?.id}.jsonc`,
            uploaded_files: fileFields,
            message: '프로필 적용 완료',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    };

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
      assetFileStorage: new InMemoryAssetFileStorage(),
      holoboxGateway: new HoloboxHttpGateway({
        baseUrl: 'http://holobox.local:4100',
        apiToken: 'hb-secret-token',
        fetchImpl: mockFetch,
      }),
      settingsRepo: new InMemorySettingsRepository(),
      workflowEngine: new N8nHttpGateway(async () => new Response('{}', { status: 200 })),
    });
  });

  it('creates granular vrm/voice/prompt assets and applies them directly to Holobox profile', async () => {
    const vrmResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'vrm',
        name: '하늘 VRM',
        vrm: {
          file: { url: '/vrm-files/haneul/haneul.vrm' },
          preview_image: { url: '/vrm-files/haneul/preview.png' },
          persona_id: 'haneul',
          persona_name: '하늘',
          base_theme: 'ttori',
          expressions_count: 15,
          spring_bones_count: 10,
        },
      },
    });
    expect(vrmResp.statusCode).toBe(201);
    const vrmAsset = vrmResp.json() as { id: string; thumbnail_url: string };
    expect(vrmAsset.thumbnail_url).toMatch(/^\/api\/assets\/files\//);

    const voiceResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'voice',
        name: '하늘 목소리',
        voice: {
          file: { url: '/vrm-files/haneul/voice.wav' },
          voice_meta: { voice: 'host-haneul', tts_engine: 'supertonic', speed: 1.04 },
          persona_id: 'haneul',
        },
      },
    });
    expect(voiceResp.statusCode).toBe(201);
    const voiceAsset = voiceResp.json() as { id: string };

    const promptResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'prompt',
        name: '하늘 성격 프롬프트',
        prompt: {
          content: '당신은 다정하고 재치 있는 심야 방송인 하늘입니다.',
          persona_id: 'haneul',
          persona_name: '하늘',
          base_theme: 'ttori',
        },
      },
    });
    expect(promptResp.statusCode).toBe(201);
    const promptAsset = promptResp.json() as { id: string };

    const applyResp = await app.server.inject({
      method: 'POST',
      url: '/api/holobox/personas/apply',
      payload: {
        persona_id: 'haneul',
        persona_name: '하늘',
        base_theme: 'ttori',
        vrm_asset_id: vrmAsset.id,
        voice_asset_id: voiceAsset.id,
        prompt_asset_id: promptAsset.id,
        save_profile_asset: true,
      },
    });
    expect(applyResp.statusCode).toBe(200);
    const applied = applyResp.json() as {
      applied: boolean;
      persona_id: string;
      profile_path: string;
      uploaded_files: string[];
      saved_profile_asset_id: string | null;
    };

    expect(applied.applied).toBe(true);
    expect(applied.persona_id).toBe('haneul');
    expect(applied.profile_path).toBe('personas/haneul.jsonc');
    expect(applied.uploaded_files).toEqual(['vrm', 'voice']);
    expect(applied.saved_profile_asset_id).toBeTruthy();

    expect(captured).toHaveLength(1);
    expect(captured[0]?.url).toBe('http://holobox.local:4100/api/studio/personas/haneul');
    expect(captured[0]?.authHeader).toBe('Bearer hb-secret-token');
    expect(captured[0]?.manifest?.name).toBe('하늘');
    expect(captured[0]?.manifest?.prompt).toContain('심야 방송인 하늘');
    expect(captured[0]?.fileFields).toEqual(['vrm', 'voice']);
  });

  it('applies reaction combining VRMA, backdrop, and camera direction to a selected persona', async () => {
    const rigResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'shorts_rig',
        name: '포인트 댄스',
        rig: {
          vrma: { url: '/vrm-files/rig/dance.vrma' },
          audio: { url: '/vrm-files/rig/beat.mp3' },
          estimated_bpm: 126,
        },
      },
    });
    const rigAsset = rigResp.json() as { id: string };

    const bgResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'backdrop',
        name: '네온 콘서트 배경',
        backdrop: {
          file: { url: '/vrm-files/stage/neon-bg.png' },
          base_theme: 'bongpro',
        },
      },
    });
    expect(bgResp.statusCode).toBe(201);
    const bgAsset = bgResp.json() as { id: string };

    const camResp = await app.server.inject({
      method: 'POST',
      url: '/api/assets',
      payload: {
        project_key: 'holobox',
        kind: 'camera_direction',
        name: '쇼케이스 4컷',
        camera: {
          base_theme: 'bongpro',
          camera_timeline: {
            loop: true,
            cues: [
              { at: 0, duration: 4, preset: 'front-full' },
              { at: 4, duration: 4, preset: 'orbit-right' },
            ],
          },
          stage_spec: { particles: 'sparkles', strobeBpm: 126 },
        },
      },
    });
    const camAsset = camResp.json() as { id: string };

    const applyResp = await app.server.inject({
      method: 'POST',
      url: '/api/holobox/reactions/apply',
      payload: {
        persona_id: 'vivi',
        reaction_id: 'sc-dance',
        reaction_name: '슈퍼챗 포인트 댄스',
        trigger_type: 'superchat',
        min_superchat_krw: 10000,
        vrma_asset_id: rigAsset.id,
        backdrop_asset_id: bgAsset.id,
        camera_asset_id: camAsset.id,
        include_rig_audio: true,
        activate_now: true,
      },
    });

    expect(applyResp.statusCode).toBe(200);
    const applied = applyResp.json() as {
      applied: boolean;
      persona_id: string;
      reaction_id: string;
      activated: boolean;
      uploaded_files: string[];
    };
    expect(applied.applied).toBe(true);
    expect(applied.persona_id).toBe('vivi');
    expect(applied.reaction_id).toBe('sc-dance');
    expect(applied.activated).toBe(true);
    expect(applied.uploaded_files).toEqual(['vrma', 'audio', 'backdrop']);

    expect(captured).toHaveLength(1);
    expect(captured[0]?.url).toBe(
      'http://holobox.local:4100/api/studio/personas/vivi/reactions/sc-dance',
    );
    expect(captured[0]?.manifest?.trigger_type).toBe('superchat');
    expect(captured[0]?.manifest?.min_superchat_krw).toBe(10000);
    expect(captured[0]?.manifest?.camera_timeline).toBeTruthy();
    expect(captured[0]?.manifest?.stage_spec).toBeTruthy();
    expect(captured[0]?.fileFields).toEqual(['vrma', 'audio', 'backdrop']);

    const listReactions = await app.server.inject({
      method: 'GET',
      url: '/api/holobox/personas/vivi/reactions',
    });
    expect(listReactions.statusCode).toBe(200);
    const reactionList = listReactions.json() as {
      connected: boolean;
      reactions: Array<{ id: string }>;
    };
    expect(reactionList.connected).toBe(true);
    expect(reactionList.reactions[0]?.id).toBe('sc-dance');
  });

  it('gracefully falls back when Holobox API is offline and returns 502 on apply', async () => {
    simulateOffline = true;

    const statusResp = await app.server.inject({ method: 'GET', url: '/api/holobox/status' });
    expect(statusResp.statusCode).toBe(200);
    expect((statusResp.json() as { ok: boolean }).ok).toBe(false);

    const listResp = await app.server.inject({ method: 'GET', url: '/api/holobox/personas' });
    expect(listResp.statusCode).toBe(200);
    const listData = listResp.json() as { connected: boolean; personas: Array<{ id: string }> };
    expect(listData.connected).toBe(false);
    expect(listData.personas.map((p) => p.id)).toEqual(['vivi', 'ttori', 'bongpro']);

    const failApply = await app.server.inject({
      method: 'POST',
      url: '/api/holobox/personas/apply',
      payload: {
        persona_id: 'haneul',
        persona_name: '하늘',
        prompt_text: '테스트 프롬프트',
      },
    });
    expect(failApply.statusCode).toBe(502);
  });
});
