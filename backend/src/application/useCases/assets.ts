import {
  ContentAsset,
  type AssetKind,
  type BackdropAssetData,
  type CameraDirectionAssetData,
  type ContentAssetData,
  type GenericAssetData,
  type HoloboxBaseTheme,
  type PersonaProfileAssetData,
  type PersonaVoiceMeta,
  type PromptAssetData,
  type ShortsRigAssetData,
  type StoredMediaFile,
  type VoiceAssetData,
  type VrmAssetData,
} from '../../domain/entities/asset.js';
import { NotFoundError } from '../../domain/errors.js';
import type {
  AssetFileStorage,
  AssetRepository,
  StoredFileBinary,
} from '../ports/assets.js';
import type { Clock, IdGenerator } from '../ports/system.js';

export interface MediaSourceInput {
  url: string;
  label?: string | null;
  mimeType?: string | null;
}

export interface PersonaAssetInput {
  personaId?: string | null;
  personaName?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  vrm?: MediaSourceInput | null;
  voice?: MediaSourceInput | null;
  voiceMeta?: PersonaVoiceMeta | null;
  illustration?: MediaSourceInput | null;
  illustrations?: MediaSourceInput[];
  expressionsCount?: number | null;
  springBonesCount?: number | null;
  notes?: string;
}

export interface ShortsRigAssetInput {
  vrma?: MediaSourceInput | null;
  bvh?: MediaSourceInput | null;
  audio?: MediaSourceInput | null;
  video?: MediaSourceInput | null;
  rigData?: MediaSourceInput | null;
  thumbnail?: MediaSourceInput | null;
  durationSec?: number | null;
  fps?: number | null;
  estimatedBpm?: number | null;
  hasBody?: boolean;
  hasFace?: boolean;
  bodyDetectionRate?: number | null;
  faceDetectionRate?: number | null;
  sourceUrl?: string | null;
}

export interface CameraDirectionAssetInput {
  cameraTimeline?: Record<string, unknown> | null;
  stageSpec?: Record<string, unknown> | null;
  backdrop?: MediaSourceInput | null;
  baseTheme?: HoloboxBaseTheme | null;
  cueCount?: number;
}

export interface VrmAssetInput {
  file?: MediaSourceInput | null;
  previewImage?: MediaSourceInput | null;
  personaId?: string | null;
  personaName?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  expressionsCount?: number | null;
  springBonesCount?: number | null;
}

export interface VoiceAssetInput {
  file?: MediaSourceInput | null;
  voiceMeta?: PersonaVoiceMeta | null;
  personaId?: string | null;
  personaName?: string | null;
}

export interface PromptAssetInput {
  content: string;
  personaId?: string | null;
  personaName?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  traits?: Record<string, unknown> | null;
}

export interface BackdropAssetInput {
  file?: MediaSourceInput | null;
  baseTheme?: HoloboxBaseTheme | null;
  stageSpec?: Record<string, unknown> | null;
}

export interface GenericAssetInput {
  files?: MediaSourceInput[];
  body?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateAssetInput {
  projectKey: string;
  kind: AssetKind;
  name: string;
  description?: string | null;
  tags?: string[];
  thumbnailUrl?: string | null;
  sourceJobId?: string | null;
  persona?: PersonaAssetInput | null;
  vrm?: VrmAssetInput | null;
  voice?: VoiceAssetInput | null;
  prompt?: PromptAssetInput | null;
  rig?: ShortsRigAssetInput | null;
  backdrop?: BackdropAssetInput | null;
  camera?: CameraDirectionAssetInput | null;
  generic?: GenericAssetInput | null;
}

export interface MergePersonaInput {
  personaId?: string | null;
  personaName?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  vrm?: MediaSourceInput | null;
  voice?: MediaSourceInput | null;
  voiceMeta?: PersonaVoiceMeta | null;
  illustration?: MediaSourceInput | null;
  illustrations?: MediaSourceInput[];
  expressionsCount?: number | null;
  springBonesCount?: number | null;
  notes?: string;
  sourceJobId?: string | null;
  tags?: string[];
  description?: string | null;
}

export interface UpdateAssetInput {
  name?: string;
  description?: string | null;
  tags?: string[];
  projectKey?: string;
  clearPersonaSlots?: Array<'vrm' | 'voice' | 'illustration'>;
  promptContent?: string;
}

export class AssetUseCases {
  constructor(
    private readonly assetRepo: AssetRepository,
    private readonly fileStorage: AssetFileStorage,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
  ) {}

  async listAssets(params: {
    projectKey?: string;
    kind?: AssetKind;
    limit?: number;
  }): Promise<ContentAsset[]> {
    return this.assetRepo.list({
      projectKey: params.projectKey?.trim().toLowerCase() || undefined,
      kind: params.kind,
      limit: params.limit ?? 200,
    });
  }

  async getAsset(assetId: string): Promise<ContentAsset> {
    const asset = await this.assetRepo.findById(assetId);
    if (!asset) {
      throw new NotFoundError(`Asset '${assetId}' not found`);
    }
    return asset;
  }

  private async mirrorOptional(
    assetId: string,
    slot: string,
    input?: MediaSourceInput | null,
    defaultMime?: string,
  ): Promise<StoredMediaFile | null> {
    if (!input || !input.url?.trim()) return null;
    return this.fileStorage.mirrorFromUrl({
      assetId,
      slot,
      sourceUrl: input.url.trim(),
      label: input.label ?? null,
      fallbackMime: input.mimeType ?? defaultMime ?? null,
    });
  }

  private async mirrorList(
    assetId: string,
    slotPrefix: string,
    items?: MediaSourceInput[],
    defaultMime?: string,
  ): Promise<StoredMediaFile[]> {
    if (!items || items.length === 0) return [];
    const results = await Promise.all(
      items
        .filter((item) => Boolean(item.url?.trim()))
        .map((item, idx) =>
          this.fileStorage.mirrorFromUrl({
            assetId,
            slot: `${slotPrefix}-${idx + 1}`,
            sourceUrl: item.url.trim(),
            label: item.label ?? null,
            fallbackMime: item.mimeType ?? defaultMime ?? null,
          }),
        ),
    );
    return results;
  }

  async createAsset(input: CreateAssetInput): Promise<ContentAsset> {
    const id = this.idGen.nextId();
    const now = this.clock.now();
    const data: ContentAssetData = {};

    if (input.kind === 'persona_profile') {
      const p = input.persona ?? {};
      const [vrm, voice, illustration, illustrations] = await Promise.all([
        this.mirrorOptional(id, 'vrm', p.vrm, 'model/gltf-binary'),
        this.mirrorOptional(id, 'voice', p.voice, 'audio/wav'),
        this.mirrorOptional(id, 'illustration', p.illustration, 'image/png'),
        this.mirrorList(id, 'illust', p.illustrations, 'image/png'),
      ]);

      const allIllustrations: StoredMediaFile[] = [];
      if (illustration) allIllustrations.push(illustration);
      for (const extra of illustrations) {
        if (!allIllustrations.some((e) => e.originalUrl === extra.originalUrl)) {
          allIllustrations.push(extra);
        }
      }

      const personaData: PersonaProfileAssetData = {
        personaId: p.personaId ?? null,
        personaName: p.personaName ?? null,
        baseTheme: p.baseTheme ?? null,
        vrm,
        voice,
        voiceMeta: p.voiceMeta ?? null,
        illustration: illustration ?? allIllustrations[0] ?? null,
        illustrations: allIllustrations,
        expressionsCount: p.expressionsCount ?? null,
        springBonesCount: p.springBonesCount ?? null,
        notes: p.notes ?? '',
      };
      data.persona = personaData;
    } else if (input.kind === 'vrm') {
      const v = input.vrm ?? {};
      const [file, previewImage] = await Promise.all([
        this.mirrorOptional(id, 'vrm', v.file, 'model/gltf-binary'),
        this.mirrorOptional(id, 'preview', v.previewImage, 'image/png'),
      ]);
      const vrmData: VrmAssetData = {
        file,
        previewImage,
        personaId: v.personaId ?? null,
        personaName: v.personaName ?? null,
        baseTheme: v.baseTheme ?? null,
        expressionsCount: v.expressionsCount ?? null,
        springBonesCount: v.springBonesCount ?? null,
      };
      data.vrm = vrmData;
    } else if (input.kind === 'voice') {
      const vo = input.voice ?? {};
      const file = await this.mirrorOptional(id, 'voice', vo.file, 'audio/wav');
      const voiceData: VoiceAssetData = {
        file,
        voiceMeta: vo.voiceMeta ?? null,
        personaId: vo.personaId ?? null,
        personaName: vo.personaName ?? null,
      };
      data.voice = voiceData;
    } else if (input.kind === 'prompt') {
      const pr = input.prompt ?? { content: '' };
      const promptData: PromptAssetData = {
        content: (pr.content ?? '').trim(),
        personaId: pr.personaId ?? null,
        personaName: pr.personaName ?? null,
        baseTheme: pr.baseTheme ?? null,
        traits: pr.traits ?? null,
      };
      data.prompt = promptData;
    } else if (input.kind === 'backdrop') {
      const bd = input.backdrop ?? {};
      const file = await this.mirrorOptional(id, 'backdrop', bd.file, 'image/png');
      const backdropData: BackdropAssetData = {
        file,
        baseTheme: bd.baseTheme ?? null,
        stageSpec: bd.stageSpec ?? null,
      };
      data.backdrop = backdropData;
    } else if (input.kind === 'shorts_rig') {
      const r = input.rig ?? {};
      const [vrma, bvh, audio, video, rigData, thumbnail] = await Promise.all([
        this.mirrorOptional(id, 'vrma', r.vrma, 'model/gltf-binary'),
        this.mirrorOptional(id, 'bvh', r.bvh, 'text/plain'),
        this.mirrorOptional(id, 'audio', r.audio, 'audio/mpeg'),
        this.mirrorOptional(id, 'video', r.video, 'video/mp4'),
        this.mirrorOptional(id, 'rig-data', r.rigData, 'application/json'),
        this.mirrorOptional(id, 'thumb', r.thumbnail, 'image/jpeg'),
      ]);

      const rigAsset: ShortsRigAssetData = {
        vrma,
        bvh,
        audio,
        video,
        rigData,
        thumbnail,
        durationSec: r.durationSec ?? null,
        fps: r.fps ?? null,
        estimatedBpm: r.estimatedBpm ?? null,
        hasBody: r.hasBody ?? true,
        hasFace: r.hasFace ?? true,
        bodyDetectionRate: r.bodyDetectionRate ?? null,
        faceDetectionRate: r.faceDetectionRate ?? null,
        sourceUrl: r.sourceUrl ?? null,
      };
      data.rig = rigAsset;
    } else if (input.kind === 'camera_direction') {
      const c = input.camera ?? {};
      const backdrop = await this.mirrorOptional(id, 'backdrop', c.backdrop, 'image/png');
      const rawCues = (c.cameraTimeline as { cues?: unknown[] } | null | undefined)?.cues;
      const cueCount = c.cueCount ?? (Array.isArray(rawCues) ? rawCues.length : 0);

      const cameraData: CameraDirectionAssetData = {
        cameraTimeline: c.cameraTimeline ?? null,
        stageSpec: c.stageSpec ?? null,
        backdrop,
        baseTheme: c.baseTheme ?? null,
        cueCount,
      };
      data.camera = cameraData;
    } else {
      const g = input.generic ?? {};
      const files = await this.mirrorList(id, 'file', g.files);
      const genericData: GenericAssetData = {
        files,
        body: g.body ?? '',
        metadata: g.metadata ?? {},
      };
      data.generic = genericData;
    }

    const asset = ContentAsset.create({
      id,
      projectKey: input.projectKey,
      kind: input.kind,
      name: input.name,
      description: input.description,
      tags: input.tags,
      thumbnailUrl: input.thumbnailUrl,
      sourceJobIds: input.sourceJobId ? [input.sourceJobId] : [],
      data,
      now,
    });

    await this.assetRepo.insert(asset);
    return asset;
  }

  async mergePersona(assetId: string, input: MergePersonaInput): Promise<ContentAsset> {
    const existing = await this.getAsset(assetId);
    const stamp = String(this.clock.now().getTime());

    const [vrm, voice, illustration, illustrations] = await Promise.all([
      input.vrm ? this.mirrorOptional(existing.id, `vrm-${stamp}`, input.vrm, 'model/gltf-binary') : Promise.resolve(undefined),
      input.voice ? this.mirrorOptional(existing.id, `voice-${stamp}`, input.voice, 'audio/wav') : Promise.resolve(undefined),
      input.illustration
        ? this.mirrorOptional(existing.id, `illustration-${stamp}`, input.illustration, 'image/png')
        : Promise.resolve(undefined),
      input.illustrations && input.illustrations.length > 0
        ? this.mirrorList(existing.id, `illust-${stamp}`, input.illustrations, 'image/png')
        : Promise.resolve([]),
    ]);

    const patch: Partial<PersonaProfileAssetData> = {};
    if (input.personaId !== undefined) patch.personaId = input.personaId;
    if (input.personaName !== undefined) patch.personaName = input.personaName;
    if (input.baseTheme !== undefined) patch.baseTheme = input.baseTheme;
    if (vrm !== undefined) patch.vrm = vrm;
    if (voice !== undefined) patch.voice = voice;
    if (input.voiceMeta !== undefined) patch.voiceMeta = input.voiceMeta;
    if (illustration !== undefined) patch.illustration = illustration;
    if (input.expressionsCount !== undefined) patch.expressionsCount = input.expressionsCount;
    if (input.springBonesCount !== undefined) patch.springBonesCount = input.springBonesCount;
    if (input.notes !== undefined) patch.notes = input.notes;

    const merged = existing.mergePersona({
      patch,
      appendIllustrations: illustrations,
      sourceJobId: input.sourceJobId,
      tags: input.tags,
      description: input.description,
      now: this.clock.now(),
    });

    await this.assetRepo.update(merged);
    return merged;
  }

  async updateAsset(assetId: string, input: UpdateAssetInput): Promise<ContentAsset> {
    const existing = await this.getAsset(assetId);
    let nextData: ContentAssetData | undefined;
    let nextThumbnail: string | null | undefined;

    if (
      existing.kind === 'persona_profile' &&
      input.clearPersonaSlots &&
      input.clearPersonaSlots.length > 0
    ) {
      const currentPersona = { ...(existing.data.persona ?? {}) };
      for (const slot of input.clearPersonaSlots) {
        if (slot === 'vrm') {
          if (currentPersona.vrm?.storageKey) {
            await this.fileStorage.deleteFile(currentPersona.vrm.storageKey);
          }
          currentPersona.vrm = null;
        } else if (slot === 'voice') {
          if (currentPersona.voice?.storageKey) {
            await this.fileStorage.deleteFile(currentPersona.voice.storageKey);
          }
          currentPersona.voice = null;
          currentPersona.voiceMeta = null;
        } else if (slot === 'illustration') {
          if (currentPersona.illustration?.storageKey) {
            await this.fileStorage.deleteFile(currentPersona.illustration.storageKey);
          }
          currentPersona.illustration = null;
          nextThumbnail = currentPersona.illustrations?.find((i) => i.url !== existing.thumbnailUrl)?.url ?? null;
        }
      }
      nextData = {
        ...existing.data,
        persona: currentPersona,
      };
    }

    if (existing.kind === 'prompt' && input.promptContent !== undefined) {
      nextData = {
        ...(nextData ?? existing.data),
        prompt: {
          ...(existing.data.prompt ?? { content: '' }),
          content: input.promptContent.trim(),
        },
      };
    }

    const updated = existing.update({
      name: input.name,
      description: input.description,
      tags: input.tags,
      projectKey: input.projectKey,
      thumbnailUrl: nextThumbnail,
      data: nextData,
      now: this.clock.now(),
    });

    await this.assetRepo.update(updated);
    return updated;
  }

  async deleteAsset(assetId: string): Promise<void> {
    const existing = await this.getAsset(assetId);
    await this.assetRepo.delete(existing.id);
    await this.fileStorage.deleteAssetDirectory(existing.id);
  }

  async readAssetFile(
    storageKey: string,
    range?: { start: number; end?: number },
  ): Promise<StoredFileBinary | null> {
    return this.fileStorage.readFile(storageKey, range);
  }
}
