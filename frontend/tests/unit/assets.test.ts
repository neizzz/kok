import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ToastStore } from '../../src/adapters/notifications/toastStore.ts';
import type { AssetGateway, HoloboxGateway } from '../../src/application/ports/gateways.ts';
import { AssetUseCases } from '../../src/application/useCases/assets.ts';
import { HoloboxUseCases } from '../../src/application/useCases/holobox.ts';
import {
  buildStudioProjectDirectory,
  extractAssetDraftFromJob,
  listSelectableBackdropAssets,
  listSelectablePromptAssets,
  listSelectableVoiceAssets,
  listSelectableVrmAssets,
  resolveHoloboxLiveComposition,
  type ContentAsset,
} from '../../src/domain/entities/asset.ts';

function makeAsset(overrides: Partial<ContentAsset>): ContentAsset {
  return {
    id: overrides.id ?? 'asset-1',
    project_key: overrides.project_key ?? 'holobox',
    kind: overrides.kind ?? 'persona_profile',
    name: overrides.name ?? '테스트 에셋',
    description: overrides.description ?? '',
    tags: overrides.tags ?? [],
    thumbnail_url: overrides.thumbnail_url ?? null,
    source_job_ids: overrides.source_job_ids ?? [],
    data: overrides.data ?? {},
    created_at: overrides.created_at ?? '2026-12-30T00:00:00.000Z',
    updated_at: overrides.updated_at ?? '2026-12-30T00:00:00.000Z',
  };
}

describe('Permanent Content Assets Domain & Studio Composition', () => {
  it('auto-detects shorts rig, persona profile (illustration/voice/VRM), and camera direction drafts from jobs', () => {
    const rigDraft = extractAssetDraftFromJob({
      jobId: 'job-rig',
      title: '[쇼츠 리깅] 챌린지 댄스',
      sourceName: '쇼츠 뼈대·얼굴 리깅 파이프라인',
      artifact: {
        content_type: 'markdown',
        title: '[쇼츠 리깅] 챌린지 댄스',
        body: '- 뼈대 추출 완료',
        media: [],
        metadata: {
          category: '리깅·모션',
          rig_viewer: {
            video_url: '/vrm-files/rig-1/source.mp4',
            audio_url: '/vrm-files/rig-1/audio.mp3',
            thumbnail_url: '/vrm-files/rig-1/thumb.jpg',
            rig_data_url: '/vrm-files/rig-1/rig_data.json',
            vrma_url: '/vrm-files/rig-1/motion.vrma',
            duration_sec: 15.2,
            fps: 24,
            estimated_bpm: 124,
          },
        },
      },
    });
    assert.equal(rigDraft.suggestedKind, 'shorts_rig');
    assert.equal(rigDraft.suggestedProjectKey, 'holobox');
    assert.equal(rigDraft.name, '챌린지 댄스');
    assert.equal(rigDraft.rig.vrma?.url, '/vrm-files/rig-1/motion.vrma');
    assert.equal(rigDraft.rig.audio?.url, '/vrm-files/rig-1/audio.mp3');
    assert.equal(rigDraft.rig.estimatedBpm, 124);

    const vrmaOnlyDraft = extractAssetDraftFromJob({
      jobId: 'job-vrma',
      title: '[VRMA 추출] 챌린지 댄스',
      sourceName: '쇼츠 리깅 VRMA 추출기',
      artifact: {
        content_type: 'markdown',
        title: '[VRMA 추출] 챌린지 댄스',
        body: '- VRMA 추출 완료',
        media: [
          { type: 'file', url: '/vrm-files/vrma-1/motion.vrma', caption: 'motion.vrma' },
          { type: 'audio', url: '/vrm-files/vrma-1/audio.mp3', caption: 'audio.mp3' },
        ],
        metadata: {
          category: 'VRMA·모션',
          vrma_url: '/vrm-files/vrma-1/motion.vrma',
          bvh_url: '/vrm-files/vrma-1/motion.bvh',
          audio_url: '/vrm-files/vrma-1/audio.mp3',
          video_url: '/vrm-files/rig-1/source.mp4',
          rig_data_url: '/vrm-files/rig-1/rig_data.json',
          thumbnail_url: '/vrm-files/rig-1/thumbnail.jpg',
          source_url: 'https://www.youtube.com/shorts/abcdefghijk',
          duration_sec: 18.4,
          fps: 24,
          estimated_bpm: 128,
          body_framing: 'waist_up',
          camera_timeline: {
            loop: true,
            totalDuration: 18.4,
            cues: [{ at: 0, duration: 18.4, preset: 'front-medium', transition: 'cut', distanceScale: 0.72, heightOffset: 0.2 }],
          },
          holobox_embed: {
            persona: 'vivi',
            theme: 'vivi',
            vrma_url: '/vrm-files/vrma-1/motion.vrma',
            audio_url: '/vrm-files/vrma-1/audio.mp3',
            body_framing: 'waist_up',
          },
        },
      },
    });
    assert.equal(vrmaOnlyDraft.suggestedKind, 'shorts_rig');
    assert.equal(vrmaOnlyDraft.name, '챌린지 댄스');
    assert.equal(vrmaOnlyDraft.rig.vrma?.url, '/vrm-files/vrma-1/motion.vrma');
    assert.equal(vrmaOnlyDraft.rig.bvh?.url, '/vrm-files/vrma-1/motion.bvh');
    assert.equal(vrmaOnlyDraft.rig.thumbnail?.url, '/vrm-files/rig-1/thumbnail.jpg');
    assert.equal(vrmaOnlyDraft.rig.durationSec, 18.4);
    assert.equal(vrmaOnlyDraft.rig.fps, 24);
    assert.equal(vrmaOnlyDraft.rig.sourceUrl, 'https://www.youtube.com/shorts/abcdefghijk');

    const personaDraft = extractAssetDraftFromJob({
      jobId: 'job-persona',
      title: '[외형·보이스] 하늘 5시안',
      sourceName: 'Holobox 외형·보이스 생성기',
      artifact: {
        content_type: 'markdown',
        title: '[외형·보이스] 하늘 5시안',
        body: '하늘 외형 시안',
        media: [{ type: 'audio', url: '/vrm-files/haneul/tts.wav', caption: '데뷔 보이스' }],
        metadata: {
          category: '외형·보이스',
          persona_id: 'haneul',
          persona_name: '하늘',
          voice: 'F1+F3',
          variants: [
            { index: 1, style_label: '스트릿', url: '/vrm-files/haneul/v1.png' },
            { index: 2, style_label: '파스텔', url: '/vrm-files/haneul/v2.png' },
          ],
        },
      },
    });
    assert.equal(personaDraft.suggestedKind, 'persona_profile');
    assert.equal(personaDraft.name, '하늘');
    assert.equal(personaDraft.persona.voice?.url, '/vrm-files/haneul/tts.wav');
    assert.equal(personaDraft.persona.illustrations.length, 2);
    assert.equal(personaDraft.persona.illustrations[1]?.label, '시안 #2 · 파스텔');

    const cameraDraft = extractAssetDraftFromJob({
      jobId: 'job-stage',
      title: '[무대 연출] 시티팝 6컷',
      sourceName: 'Holobox 영상·카메라·무대 연출 생성기',
      artifact: {
        content_type: 'markdown',
        title: '[무대 연출] 시티팝 6컷',
        body: '네온 시티팝 연출',
        media: [],
        metadata: {
          category: '무대·연출',
          backdrop_url: '/vrm-files/stage-1/bg.png',
          camera_timeline: {
            loop: true,
            cues: [
              { at: 0, duration: 3, preset: 'front-full' },
              { at: 3, duration: 4, preset: 'orbit-right' },
            ],
          },
          stage_spec: { baseTheme: 'bongpro', particles: 'neon-rain' },
        },
      },
    });
    assert.equal(cameraDraft.suggestedKind, 'camera_direction');
    assert.equal(cameraDraft.camera.cueCount, 2);
    assert.equal(cameraDraft.camera.backdrop?.url, '/vrm-files/stage-1/bg.png');
    assert.equal(cameraDraft.camera.baseTheme, 'bongpro');
  });

  it('builds project-depth studio directory with built-in Holobox and per-kind counts', () => {
    const assets: ContentAsset[] = [
      makeAsset({
        id: 'p1',
        project_key: 'holobox',
        kind: 'persona_profile',
        thumbnail_url: '/api/assets/files/p1/illust.png',
      }),
      makeAsset({ id: 'r1', project_key: 'holobox', kind: 'shorts_rig' }),
      makeAsset({ id: 'c1', project_key: 'holobox', kind: 'camera_direction' }),
      makeAsset({ id: 'o1', project_key: 'trend-lab', kind: 'other' }),
    ];

    const dir = buildStudioProjectDirectory(assets);

    assert.equal(dir[0]?.key, 'holobox');
    assert.equal(dir[0]?.hasLiveLab, true);
    assert.equal(dir[0]?.totalCount, 3);
    assert.equal(dir[0]?.countsByKind.persona_profile, 1);
    assert.equal(dir[0]?.countsByKind.shorts_rig, 1);
    assert.equal(dir[0]?.countsByKind.camera_direction, 1);
    assert.ok(dir.some((p) => p.key === 'trend-lab' && p.totalCount === 1));
    assert.equal(dir.length, 2);
  });

  it('resolves live Holobox composition combining persona, rig, and camera direction', () => {
    const persona = makeAsset({
      id: 'p1',
      kind: 'persona_profile',
      name: '하늘',
      data: {
        persona: {
          persona_id: 'haneul',
          persona_name: '하늘',
          base_theme: 'ttori',
          vrm: {
            url: '/api/assets/files/p1/vrm.vrm',
            original_url: '/vrm-files/haneul.vrm',
            storage_key: 'p1/vrm.vrm',
            mime_type: 'model/gltf-binary',
            size_bytes: 1024,
            mirrored: true,
          },
          voice: {
            url: '/api/assets/files/p1/voice.wav',
            original_url: '/vrm-files/haneul.wav',
            storage_key: 'p1/voice.wav',
            mime_type: 'audio/wav',
            size_bytes: 512,
            mirrored: true,
          },
          illustration: {
            url: '/api/assets/files/p1/illust.png',
            original_url: '/vrm-files/haneul.png',
            storage_key: 'p1/illust.png',
            mime_type: 'image/png',
            size_bytes: 256,
            mirrored: true,
          },
        },
      },
    });
    const rig = makeAsset({
      id: 'r1',
      kind: 'shorts_rig',
      name: '댄스',
      data: {
        rig: {
          vrma: {
            url: '/api/assets/files/r1/dance.vrma',
            original_url: '/vrm-files/dance.vrma',
            storage_key: 'r1/dance.vrma',
            mime_type: 'model/gltf-binary',
            size_bytes: 100,
            mirrored: true,
          },
          audio: {
            url: '/api/assets/files/r1/beat.mp3',
            original_url: '/vrm-files/beat.mp3',
            storage_key: 'r1/beat.mp3',
            mime_type: 'audio/mpeg',
            size_bytes: 200,
            mirrored: true,
          },
        },
      },
    });
    const camera = makeAsset({
      id: 'c1',
      kind: 'camera_direction',
      name: '네온 무대',
      data: {
        camera: {
          base_theme: 'bongpro',
          camera_timeline: { loop: true, cues: [{ at: 0, duration: 4, preset: 'orbit-right' }] },
          stage_spec: { particles: 'sparkles', strobeBpm: 120 },
          backdrop: {
            url: '/api/assets/files/c1/bg.png',
            original_url: '/vrm-files/bg.png',
            storage_key: 'c1/bg.png',
            mime_type: 'image/png',
            size_bytes: 300,
            mirrored: true,
          },
        },
      },
    });

    const composed = resolveHoloboxLiveComposition({
      personaAsset: persona,
      builtinPersona: 'vivi',
      rigAsset: rig,
      cameraAsset: camera,
      themeOverride: null,
    });

    assert.equal(composed.vrmUrl, '/api/assets/files/p1/vrm.vrm');
    assert.equal(composed.voiceUrl, '/api/assets/files/p1/voice.wav');
    assert.equal(composed.illustrationUrl, '/api/assets/files/p1/illust.png');
    assert.equal(composed.vrmaUrl, '/api/assets/files/r1/dance.vrma');
    assert.equal(composed.rigAudioUrl, '/api/assets/files/r1/beat.mp3');
    assert.equal(composed.backdropUrl, '/api/assets/files/c1/bg.png');
    assert.equal(composed.theme, 'bongpro');
    assert.equal(composed.cameraTimeline?.cues.length, 1);
  });

  it('notifies user with mirror status when creating or merging assets', async () => {
    const notifier = new ToastStore({ now: () => new Date('2026-12-30T00:00:00.000Z') });
    const messages: string[] = [];
    const unsub = notifier.subscribe((list) => {
      if (list[0]) messages.push(`${list[0].variant}:${list[0].message}`);
    });

    const gateway: AssetGateway = {
      listAssets: async () => [],
      getAsset: async () => makeAsset({}),
      createAsset: async () =>
        makeAsset({
          kind: 'persona_profile',
          name: '하늘',
          data: {
            persona: {
              vrm: {
                url: '/api/assets/files/a/vrm.vrm',
                original_url: '/vrm-files/a.vrm',
                storage_key: 'a/vrm.vrm',
                mime_type: 'model/gltf-binary',
                size_bytes: 100,
                mirrored: true,
              },
              voice: {
                url: '/vrm-files/a.wav',
                original_url: '/vrm-files/a.wav',
                storage_key: null,
                mime_type: 'audio/wav',
                size_bytes: null,
                mirrored: false,
                mirror_error: 'offline',
              },
            },
          },
        }),
      mergePersona: async () => makeAsset({ name: '하늘' }),
      updateAsset: async () => makeAsset({ name: '하늘 v2' }),
      deleteAsset: async () => undefined,
    };

    const uc = new AssetUseCases(gateway, notifier);
    await uc.createAsset({ project_key: 'holobox', kind: 'persona_profile', name: '하늘' });
    await uc.mergePersona('asset-1', { source_job_id: 'job-2' });

    unsub();
    notifier.clear();

    assert.ok(messages.some((m) => m.includes('영구 보관 1개 · 원본 링크 폴백 1개')));
    assert.ok(messages.some((m) => m.includes("페르소나 '하늘'에 병합 저장했습니다.")));
  });

  it('auto-detects granular vrm, voice, and prompt drafts and lists selectable assets for persona/reaction builders', async () => {
    const vrmDraft = extractAssetDraftFromJob({
      jobId: 'job-vrm-only',
      title: '[VRoid VRM 완성] 하늘 (haneul)',
      sourceName: 'Holobox VRoid 아바타 커스터마이저',
      artifact: {
        content_type: 'markdown',
        title: '[VRoid VRM 완성] 하늘 (haneul)',
        body: 'VRM 완료',
        media: [{ type: 'file', url: '/vrm-files/haneul/haneul.vrm', caption: 'haneul.vrm' }],
        metadata: {
          category: 'VRM',
          persona_id: 'haneul',
          persona_name: '하늘',
          vrm_url: '/vrm-files/haneul/haneul.vrm',
        },
      },
    });
    assert.equal(vrmDraft.suggestedKind, 'vrm');
    assert.ok(vrmDraft.availableKinds.includes('vrm'));
    assert.ok(vrmDraft.availableKinds.includes('persona_profile'));

    const promptDraft = extractAssetDraftFromJob({
      jobId: 'job-prompt-only',
      title: '[신규 방송인] 하늘 (haneul)',
      sourceName: 'Holobox 페르소나 기획기 (LLM)',
      artifact: {
        content_type: 'markdown',
        title: '[신규 방송인] 하늘 (haneul)',
        body: '심야 라디오 스타일의 차분한 방송인',
        media: [],
        metadata: {
          category: '신규 방송인 개발',
          persona_id: 'haneul',
        },
      },
    });
    assert.equal(promptDraft.suggestedKind, 'prompt');
    assert.equal(promptDraft.prompt.content, '심야 라디오 스타일의 차분한 방송인');

    const assets: ContentAsset[] = [
      makeAsset({
        id: 'vrm-1',
        kind: 'vrm',
        name: '하늘 VRM',
        data: {
          vrm: {
            file: {
              url: '/api/assets/files/vrm-1/avatar.vrm',
              original_url: '/vrm-files/avatar.vrm',
              storage_key: 'vrm-1/avatar.vrm',
              mime_type: 'model/gltf-binary',
              size_bytes: 100,
              mirrored: true,
            },
          },
        },
      }),
      makeAsset({
        id: 'voice-1',
        kind: 'voice',
        name: '하늘 보이스',
        data: {
          voice: {
            file: {
              url: '/api/assets/files/voice-1/voice.wav',
              original_url: '/vrm-files/voice.wav',
              storage_key: 'voice-1/voice.wav',
              mime_type: 'audio/wav',
              size_bytes: 50,
              mirrored: true,
            },
          },
        },
      }),
      makeAsset({
        id: 'prompt-1',
        kind: 'prompt',
        name: '하늘 프롬프트',
        data: {
          prompt: { content: '다정한 심야 라디오 진행자' },
        },
      }),
      makeAsset({
        id: 'bg-1',
        kind: 'backdrop',
        name: '네온 무대 배경',
        data: {
          backdrop: {
            file: {
              url: '/api/assets/files/bg-1/bg.png',
              original_url: '/vrm-files/bg.png',
              storage_key: 'bg-1/bg.png',
              mime_type: 'image/png',
              size_bytes: 80,
              mirrored: true,
            },
          },
        },
      }),
    ];

    assert.equal(listSelectableVrmAssets(assets).length, 1);
    assert.equal(listSelectableVoiceAssets(assets).length, 1);
    assert.equal(listSelectablePromptAssets(assets).length, 1);
    assert.equal(listSelectableBackdropAssets(assets).length, 1);

    const notifier = new ToastStore({ now: () => new Date('2027-01-01T00:00:00.000Z') });
    const toastMsgs: string[] = [];
    const unsub = notifier.subscribe((list) => {
      if (list[0]) toastMsgs.push(list[0].message);
    });
    const hbGateway: HoloboxGateway = {
      getStatus: async () => ({ ok: true, base_url: 'http://localhost:4100', version: '1.0', message: 'ok' }),
      listPersonas: async () => ({ connected: true, base_url: 'http://localhost:4100', error: null, personas: [] }),
      listPersonaReactions: async () => ({ connected: true, base_url: 'http://localhost:4100', error: null, reactions: [] }),
      applyPersona: async () => ({
        applied: true,
        persona_id: 'haneul',
        persona_name: '하늘',
        base_theme: 'vivi',
        profile_path: 'personas/haneul.jsonc',
        uploaded_files: ['avatar.vrm'],
        saved_profile_asset_id: 'p-1',
        message: '하늘 프로필 적용 완료',
      }),
      applyReaction: async () => ({
        applied: true,
        persona_id: 'vivi',
        reaction_id: 'dance-1',
        reaction_name: '포인트 댄스',
        uploaded_files: ['dance.vrma'],
        activated: true,
        message: '리액션 반영 완료',
      }),
    };
    const hbUc = new HoloboxUseCases(hbGateway, notifier);
    await hbUc.applyPersona({ persona_id: 'haneul', persona_name: '하늘', base_theme: 'vivi' });
    await hbUc.applyReaction({
      persona_id: 'vivi',
      reaction_name: '포인트 댄스',
      trigger_type: 'manual',
    });
    unsub();

    assert.ok(toastMsgs.includes('하늘 프로필 적용 완료'));
    assert.ok(toastMsgs.includes('리액션 반영 완료'));
  });
});
