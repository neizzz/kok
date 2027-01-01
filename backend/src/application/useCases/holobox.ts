import {
  ContentAsset,
  type HoloboxBaseTheme,
  type PersonaVoiceMeta,
  type StoredMediaFile,
} from '../../domain/entities/asset.js';
import {
  deriveHoloboxSlug,
  HOLOBOX_BUILTIN_PERSONAS,
  normalizeHoloboxId,
  normalizeKeywords,
  validateHoloboxDisplayName,
  type HoloboxPersonaApplyResult,
  type HoloboxPersonaSummary,
  type HoloboxReactionApplyResult,
  type HoloboxReactionSummary,
  type HoloboxReactionTriggerType,
  type HoloboxStudioStatus,
} from '../../domain/entities/holobox.js';
import { NotFoundError, ValidationError } from '../../domain/errors.js';
import type { AssetFileStorage, AssetRepository } from '../ports/assets.js';
import type { HoloboxBinaryAttachment, HoloboxStudioGateway } from '../ports/holobox.js';
import type { Clock, IdGenerator } from '../ports/system.js';

export interface ApplyHoloboxPersonaInput {
  personaId: string;
  personaName: string;
  baseTheme?: HoloboxBaseTheme;
  vrmAssetId?: string | null;
  voiceAssetId?: string | null;
  promptAssetId?: string | null;
  promptText?: string | null;
  saveProfileAsset?: boolean;
}

export interface ApplyHoloboxReactionInput {
  personaId: string;
  reactionId?: string | null;
  reactionName: string;
  triggerType?: HoloboxReactionTriggerType;
  triggerKeywords?: string[];
  minSuperchatKrw?: number | null;
  vrmaAssetId?: string | null;
  backdropAssetId?: string | null;
  cameraAssetId?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  includeRigAudio?: boolean;
  activateNow?: boolean;
}

export interface ListHoloboxPersonasResult {
  connected: boolean;
  baseUrl: string;
  error: string | null;
  personas: HoloboxPersonaSummary[];
}

export interface ListHoloboxReactionsResult {
  connected: boolean;
  baseUrl: string;
  error: string | null;
  reactions: HoloboxReactionSummary[];
}

async function readStoredBinary(
  fileStorage: AssetFileStorage,
  file?: StoredMediaFile | null,
): Promise<HoloboxBinaryAttachment | null> {
  if (!file?.storageKey) return null;
  const bin = await fileStorage.readFile(file.storageKey);
  if (!bin) return null;

  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of bin.stream) {
    chunks.push(chunk);
    total += chunk.byteLength;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    bytes: merged,
    fileName: bin.fileName,
    contentType: file.mimeType || bin.contentType || 'application/octet-stream',
  };
}

function extractVrmFile(asset: ContentAsset): StoredMediaFile | null {
  if (asset.kind === 'vrm') return asset.data.vrm?.file ?? null;
  if (asset.kind === 'persona_profile') return asset.data.persona?.vrm ?? null;
  return null;
}

function extractVoiceFileAndMeta(asset: ContentAsset): {
  file: StoredMediaFile | null;
  meta: PersonaVoiceMeta | null;
} {
  if (asset.kind === 'voice') {
    return {
      file: asset.data.voice?.file ?? null,
      meta: asset.data.voice?.voiceMeta ?? null,
    };
  }
  if (asset.kind === 'persona_profile') {
    return {
      file: asset.data.persona?.voice ?? null,
      meta: asset.data.persona?.voiceMeta ?? null,
    };
  }
  return { file: null, meta: null };
}

function extractPromptContentAndTraits(asset: ContentAsset): {
  content: string;
  traits: Record<string, unknown> | null;
} {
  if (asset.kind === 'prompt') {
    return {
      content: asset.data.prompt?.content ?? '',
      traits: asset.data.prompt?.traits ?? null,
    };
  }
  if (asset.kind === 'persona_profile') {
    return {
      content: asset.data.persona?.notes ?? '',
      traits: null,
    };
  }
  return { content: '', traits: null };
}

function extractBackdropFile(asset: ContentAsset): StoredMediaFile | null {
  if (asset.kind === 'backdrop') return asset.data.backdrop?.file ?? null;
  if (asset.kind === 'camera_direction') return asset.data.camera?.backdrop ?? null;
  return null;
}

export class HoloboxUseCases {
  constructor(
    private readonly assetRepo: AssetRepository,
    private readonly fileStorage: AssetFileStorage,
    private readonly holoboxGateway: HoloboxStudioGateway,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
  ) {}

  async getStatus(): Promise<HoloboxStudioStatus> {
    return this.holoboxGateway.checkHealth();
  }

  async listPersonas(): Promise<ListHoloboxPersonasResult> {
    const baseUrl = this.holoboxGateway.getBaseUrl();
    let connected = false;
    let error: string | null = null;
    let remotePersonas: HoloboxPersonaSummary[] = [];

    try {
      remotePersonas = await this.holoboxGateway.listPersonas();
      connected = true;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Holobox Studio API에 연결할 수 없습니다.';
    }

    const byId = new Map<string, HoloboxPersonaSummary>();

    for (const remote of remotePersonas) {
      byId.set(remote.id.toLowerCase(), remote);
    }

    for (const builtin of HOLOBOX_BUILTIN_PERSONAS) {
      if (!byId.has(builtin.id)) {
        byId.set(builtin.id, {
          id: builtin.id,
          name: builtin.name,
          baseTheme: builtin.id,
          source: 'builtin',
          hasVrm: true,
          hasVoice: true,
          hasPrompt: true,
          reactionsCount: 0,
          updatedAt: null,
        });
      }
    }

    const localProfiles = await this.assetRepo.list({
      projectKey: 'holobox',
      kind: 'persona_profile',
      limit: 200,
    });
    for (const profile of localProfiles) {
      const pid = (profile.data.persona?.personaId || '').trim().toLowerCase();
      if (!pid || byId.has(pid)) continue;
      byId.set(pid, {
        id: pid,
        name: profile.data.persona?.personaName || profile.name,
        baseTheme: profile.data.persona?.baseTheme || 'vivi',
        source: 'kok_local',
        hasVrm: Boolean(profile.data.persona?.vrm),
        hasVoice: Boolean(profile.data.persona?.voice),
        hasPrompt: Boolean(profile.data.persona?.notes?.trim()),
        reactionsCount: 0,
        updatedAt: profile.updatedAt.toISOString(),
      });
    }

    return {
      connected,
      baseUrl,
      error,
      personas: Array.from(byId.values()),
    };
  }

  async listPersonaReactions(rawPersonaId: string): Promise<ListHoloboxReactionsResult> {
    const personaId = normalizeHoloboxId(rawPersonaId, '페르소나 ID');
    const baseUrl = this.holoboxGateway.getBaseUrl();
    try {
      const reactions = await this.holoboxGateway.listPersonaReactions(personaId);
      return { connected: true, baseUrl, error: null, reactions };
    } catch (err) {
      return {
        connected: false,
        baseUrl,
        error: err instanceof Error ? err.message : 'Holobox 리액션 목록을 불러오지 못했습니다.',
        reactions: [],
      };
    }
  }

  async createAndApplyPersona(input: ApplyHoloboxPersonaInput): Promise<HoloboxPersonaApplyResult> {
    const personaId = normalizeHoloboxId(input.personaId, '페르소나 ID');
    const personaName = validateHoloboxDisplayName(input.personaName, '페르소나 이름');
    const baseTheme: HoloboxBaseTheme = input.baseTheme ?? 'vivi';

    let vrmFile: StoredMediaFile | null = null;
    let vrmPreview: StoredMediaFile | null = null;
    let expressionsCount: number | null = null;
    let springBonesCount: number | null = null;
    if (input.vrmAssetId) {
      const asset = await this.assetRepo.findById(input.vrmAssetId);
      if (!asset) {
        throw new NotFoundError(`선택한 VRM 에셋('${input.vrmAssetId}')을 찾을 수 없습니다.`);
      }
      vrmFile = extractVrmFile(asset);
      if (!vrmFile) {
        throw new ValidationError(`에셋 '${asset.name}'에 VRM 파일이 없습니다.`);
      }
      if (asset.kind === 'vrm') {
        vrmPreview = asset.data.vrm?.previewImage ?? null;
        expressionsCount = asset.data.vrm?.expressionsCount ?? null;
        springBonesCount = asset.data.vrm?.springBonesCount ?? null;
      } else if (asset.kind === 'persona_profile') {
        vrmPreview = asset.data.persona?.illustration ?? null;
        expressionsCount = asset.data.persona?.expressionsCount ?? null;
        springBonesCount = asset.data.persona?.springBonesCount ?? null;
      }
    }

    let voiceFile: StoredMediaFile | null = null;
    let voiceMeta: PersonaVoiceMeta | null = null;
    if (input.voiceAssetId) {
      const asset = await this.assetRepo.findById(input.voiceAssetId);
      if (!asset) {
        throw new NotFoundError(`선택한 목소리 에셋('${input.voiceAssetId}')을 찾을 수 없습니다.`);
      }
      const extracted = extractVoiceFileAndMeta(asset);
      voiceFile = extracted.file;
      voiceMeta = extracted.meta;
      if (!voiceFile && !voiceMeta) {
        throw new ValidationError(`에셋 '${asset.name}'에 목소리 데이터가 없습니다.`);
      }
    }

    let promptContent = (input.promptText ?? '').trim();
    let promptTraits: Record<string, unknown> | null = null;
    if (input.promptAssetId) {
      const asset = await this.assetRepo.findById(input.promptAssetId);
      if (!asset) {
        throw new NotFoundError(`선택한 프롬프트 에셋('${input.promptAssetId}')을 찾을 수 없습니다.`);
      }
      const extracted = extractPromptContentAndTraits(asset);
      if (!promptContent) {
        promptContent = extracted.content.trim();
      }
      promptTraits = extracted.traits;
    }

    if (!vrmFile && !voiceFile && !voiceMeta && !promptContent) {
      throw new ValidationError(
        'VRM, 목소리, 프롬프트 중 최소 1개 이상을 선택하거나 입력해야 합니다.',
      );
    }

    const [vrmBinary, voiceBinary] = await Promise.all([
      readStoredBinary(this.fileStorage, vrmFile),
      readStoredBinary(this.fileStorage, voiceFile),
    ]);

    const applyResult = await this.holoboxGateway.applyPersonaProfile({
      personaId,
      personaName,
      baseTheme,
      prompt: promptContent,
      traits: promptTraits,
      voiceMeta,
      vrm: vrmBinary,
      vrmUrlFallback: !vrmBinary ? (vrmFile?.originalUrl ?? vrmFile?.url ?? null) : null,
      voice: voiceBinary,
      voiceUrlFallback: !voiceBinary ? (voiceFile?.originalUrl ?? voiceFile?.url ?? null) : null,
      sourceAssetIds: {
        vrmAssetId: input.vrmAssetId ?? null,
        voiceAssetId: input.voiceAssetId ?? null,
        promptAssetId: input.promptAssetId ?? null,
      },
    });

    let savedProfileAssetId: string | null = null;
    if (input.saveProfileAsset !== false) {
      const existingProfiles = await this.assetRepo.list({
        projectKey: 'holobox',
        kind: 'persona_profile',
        limit: 200,
      });
      const matched = existingProfiles.find(
        (p) => (p.data.persona?.personaId ?? '').trim().toLowerCase() === personaId,
      );
      const now = this.clock.now();

      if (matched) {
        const updated = matched.mergePersona({
          patch: {
            personaId,
            personaName,
            baseTheme,
            ...(vrmFile ? { vrm: vrmFile } : {}),
            ...(voiceFile ? { voice: voiceFile } : {}),
            ...(voiceMeta ? { voiceMeta } : {}),
            ...(vrmPreview ? { illustration: vrmPreview } : {}),
            ...(expressionsCount !== null ? { expressionsCount } : {}),
            ...(springBonesCount !== null ? { springBonesCount } : {}),
            ...(promptContent ? { notes: promptContent } : {}),
          },
          now,
        });
        await this.assetRepo.update(updated);
        savedProfileAssetId = updated.id;
      } else {
        const created = ContentAsset.create({
          id: this.idGen.nextId(),
          projectKey: 'holobox',
          kind: 'persona_profile',
          name: personaName,
          description: `Holobox 프로필(${personaId})에 적용됨`,
          tags: ['Holobox', personaId],
          data: {
            persona: {
              personaId,
              personaName,
              baseTheme,
              vrm: vrmFile,
              voice: voiceFile,
              voiceMeta,
              illustration: vrmPreview,
              illustrations: vrmPreview ? [vrmPreview] : [],
              expressionsCount,
              springBonesCount,
              notes: promptContent,
            },
          },
          now,
        });
        await this.assetRepo.insert(created);
        savedProfileAssetId = created.id;
      }
    }

    return {
      ...applyResult,
      savedProfileAssetId,
    };
  }

  async createAndApplyReaction(
    input: ApplyHoloboxReactionInput,
  ): Promise<HoloboxReactionApplyResult> {
    const personaId = normalizeHoloboxId(input.personaId, '대상 페르소나 ID');
    const reactionName = validateHoloboxDisplayName(input.reactionName, '리액션 이름');
    const reactionId = input.reactionId?.trim()
      ? normalizeHoloboxId(input.reactionId, '리액션 ID')
      : deriveHoloboxSlug(reactionName, 'reaction');
    const triggerType: HoloboxReactionTriggerType = input.triggerType ?? 'manual';
    const triggerKeywords = normalizeKeywords(input.triggerKeywords);
    const minSuperchatKrw =
      typeof input.minSuperchatKrw === 'number' &&
      Number.isFinite(input.minSuperchatKrw) &&
      input.minSuperchatKrw > 0
        ? Math.round(input.minSuperchatKrw)
        : null;

    let vrmaFile: StoredMediaFile | null = null;
    let rigAudioFile: StoredMediaFile | null = null;
    if (input.vrmaAssetId) {
      const asset = await this.assetRepo.findById(input.vrmaAssetId);
      if (!asset) {
        throw new NotFoundError(`선택한 VRMA 리깅 에셋('${input.vrmaAssetId}')을 찾을 수 없습니다.`);
      }
      if (asset.kind !== 'shorts_rig' || !asset.data.rig?.vrma) {
        throw new ValidationError(`에셋 '${asset.name}'에 VRMA 모션 파일이 없습니다.`);
      }
      vrmaFile = asset.data.rig.vrma;
      if (input.includeRigAudio !== false) {
        rigAudioFile = asset.data.rig.audio ?? null;
      }
    }

    let backdropFile: StoredMediaFile | null = null;
    let backdropStageSpec: Record<string, unknown> | null = null;
    let backdropTheme: HoloboxBaseTheme | null = null;
    if (input.backdropAssetId) {
      const asset = await this.assetRepo.findById(input.backdropAssetId);
      if (!asset) {
        throw new NotFoundError(`선택한 배경 에셋('${input.backdropAssetId}')을 찾을 수 없습니다.`);
      }
      backdropFile = extractBackdropFile(asset);
      if (!backdropFile) {
        throw new ValidationError(`에셋 '${asset.name}'에 배경 이미지가 없습니다.`);
      }
      if (asset.kind === 'backdrop') {
        backdropStageSpec = asset.data.backdrop?.stageSpec ?? null;
        backdropTheme = asset.data.backdrop?.baseTheme ?? null;
      } else if (asset.kind === 'camera_direction') {
        backdropTheme = asset.data.camera?.baseTheme ?? null;
      }
    }

    let cameraTimeline: Record<string, unknown> | null = null;
    let stageSpec: Record<string, unknown> | null = null;
    let cameraTheme: HoloboxBaseTheme | null = null;
    if (input.cameraAssetId) {
      const asset = await this.assetRepo.findById(input.cameraAssetId);
      if (!asset) {
        throw new NotFoundError(
          `선택한 카메라 연출 에셋('${input.cameraAssetId}')을 찾을 수 없습니다.`,
        );
      }
      if (asset.kind !== 'camera_direction' || !asset.data.camera) {
        throw new ValidationError(`에셋 '${asset.name}'에 카메라·무대 연출 데이터가 없습니다.`);
      }
      cameraTimeline = asset.data.camera.cameraTimeline ?? null;
      stageSpec = asset.data.camera.stageSpec ?? null;
      cameraTheme = asset.data.camera.baseTheme ?? null;
      if (!backdropFile && asset.data.camera.backdrop) {
        backdropFile = asset.data.camera.backdrop;
      }
    }

    const resolvedStageSpec = stageSpec ?? backdropStageSpec;
    const resolvedTheme = input.baseTheme ?? cameraTheme ?? backdropTheme ?? null;

    if (!vrmaFile && !backdropFile && !cameraTimeline && !resolvedStageSpec) {
      throw new ValidationError(
        'VRMA 모션, 배경, 카메라 연출 중 최소 1개 이상을 선택해야 합니다.',
      );
    }

    const [vrmaBinary, audioBinary, backdropBinary] = await Promise.all([
      readStoredBinary(this.fileStorage, vrmaFile),
      readStoredBinary(this.fileStorage, rigAudioFile),
      readStoredBinary(this.fileStorage, backdropFile),
    ]);

    return this.holoboxGateway.applyPersonaReaction({
      personaId,
      reactionId,
      reactionName,
      triggerType,
      triggerKeywords,
      minSuperchatKrw,
      baseTheme: resolvedTheme,
      cameraTimeline,
      stageSpec: resolvedStageSpec,
      vrma: vrmaBinary,
      vrmaUrlFallback: !vrmaBinary ? (vrmaFile?.originalUrl ?? vrmaFile?.url ?? null) : null,
      audio: audioBinary,
      audioUrlFallback: !audioBinary ? (rigAudioFile?.originalUrl ?? rigAudioFile?.url ?? null) : null,
      backdrop: backdropBinary,
      backdropUrlFallback: !backdropBinary
        ? (backdropFile?.originalUrl ?? backdropFile?.url ?? null)
        : null,
      activateNow: input.activateNow ?? false,
      sourceAssetIds: {
        vrmaAssetId: input.vrmaAssetId ?? null,
        backdropAssetId: input.backdropAssetId ?? null,
        cameraAssetId: input.cameraAssetId ?? null,
      },
    });
  }
}
