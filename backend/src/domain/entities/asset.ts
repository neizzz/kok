import { ValidationError } from '../errors.js';

export const ASSET_KINDS = [
  'persona_profile',
  'vrm',
  'voice',
  'prompt',
  'shorts_rig',
  'backdrop',
  'camera_direction',
  'other',
] as const;

export type AssetKind = (typeof ASSET_KINDS)[number];

export type HoloboxBaseTheme = 'vivi' | 'ttori' | 'bongpro';

export interface StoredMediaFile {
  url: string;
  originalUrl: string;
  storageKey: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  label?: string | null;
  mirrored: boolean;
  mirrorError?: string | null;
}

export interface PersonaVoiceMeta {
  voice?: string | null;
  styleBlend?: unknown;
  processing?: unknown;
  instruct?: string | null;
  recipeUrl?: string | null;
  ttsEngine?: string | null;
  speed?: number | null;
}

export interface PersonaProfileAssetData {
  personaId?: string | null;
  personaName?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  vrm?: StoredMediaFile | null;
  voice?: StoredMediaFile | null;
  voiceMeta?: PersonaVoiceMeta | null;
  illustration?: StoredMediaFile | null;
  illustrations?: StoredMediaFile[];
  expressionsCount?: number | null;
  springBonesCount?: number | null;
  notes?: string;
}

export interface ShortsRigAssetData {
  vrma?: StoredMediaFile | null;
  bvh?: StoredMediaFile | null;
  audio?: StoredMediaFile | null;
  video?: StoredMediaFile | null;
  rigData?: StoredMediaFile | null;
  thumbnail?: StoredMediaFile | null;
  durationSec?: number | null;
  fps?: number | null;
  estimatedBpm?: number | null;
  hasBody?: boolean;
  hasFace?: boolean;
  bodyDetectionRate?: number | null;
  faceDetectionRate?: number | null;
  sourceUrl?: string | null;
}

export interface CameraDirectionAssetData {
  cameraTimeline?: Record<string, unknown> | null;
  stageSpec?: Record<string, unknown> | null;
  backdrop?: StoredMediaFile | null;
  baseTheme?: HoloboxBaseTheme | null;
  cueCount?: number;
}

export interface VrmAssetData {
  file?: StoredMediaFile | null;
  previewImage?: StoredMediaFile | null;
  personaId?: string | null;
  personaName?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  expressionsCount?: number | null;
  springBonesCount?: number | null;
}

export interface VoiceAssetData {
  file?: StoredMediaFile | null;
  voiceMeta?: PersonaVoiceMeta | null;
  personaId?: string | null;
  personaName?: string | null;
}

export interface PromptAssetData {
  content: string;
  personaId?: string | null;
  personaName?: string | null;
  baseTheme?: HoloboxBaseTheme | null;
  traits?: Record<string, unknown> | null;
}

export interface BackdropAssetData {
  file?: StoredMediaFile | null;
  baseTheme?: HoloboxBaseTheme | null;
  stageSpec?: Record<string, unknown> | null;
}

export interface GenericAssetData {
  files?: StoredMediaFile[];
  body?: string;
  metadata?: Record<string, unknown>;
}

export interface ContentAssetData {
  persona?: PersonaProfileAssetData | null;
  vrm?: VrmAssetData | null;
  voice?: VoiceAssetData | null;
  prompt?: PromptAssetData | null;
  rig?: ShortsRigAssetData | null;
  backdrop?: BackdropAssetData | null;
  camera?: CameraDirectionAssetData | null;
  generic?: GenericAssetData | null;
}

export interface ContentAssetProps {
  id: string;
  projectKey: string;
  kind: AssetKind;
  name: string;
  description: string;
  tags: string[];
  thumbnailUrl: string | null;
  sourceJobIds: string[];
  data: ContentAssetData;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizeProjectKey(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) {
    throw new ValidationError('프로젝트 키는 비어 있을 수 없습니다.');
  }
  if (cleaned.length > 64) {
    throw new ValidationError('프로젝트 키는 64자 이하로 입력하세요.');
  }
  return cleaned;
}

export function validateAssetName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError('에셋 이름은 비어 있을 수 없습니다.');
  }
  if (trimmed.length > 140) {
    throw new ValidationError('에셋 이름은 140자 이하로 입력하세요.');
  }
  return trimmed;
}

export function normalizeDescription(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed.length > 1000) {
    throw new ValidationError('에셋 설명은 1000자 이하로 입력하세요.');
  }
  return trimmed;
}

export function normalizeTags(tags?: string[] | null): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    if (typeof tag !== 'string') continue;
    const cleaned = tag.trim().replace(/^#+/, '').slice(0, 40);
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(cleaned);
    if (result.length >= 12) break;
  }
  return result;
}

export function mergeUniqueStrings(existing: string[], additions: (string | null | undefined)[]): string[] {
  const set = new Set<string>();
  const out: string[] = [];
  for (const item of [...existing, ...additions]) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || set.has(trimmed)) continue;
    set.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function deriveThumbnailUrl(
  kind: AssetKind,
  data: ContentAssetData,
  explicit?: string | null,
): string | null {
  if (explicit && explicit.trim()) return explicit.trim();
  if (kind === 'persona_profile') {
    return (
      data.persona?.illustration?.url ??
      data.persona?.illustrations?.[0]?.url ??
      null
    );
  }
  if (kind === 'vrm') {
    return data.vrm?.previewImage?.url ?? null;
  }
  if (kind === 'shorts_rig') {
    return data.rig?.thumbnail?.url ?? null;
  }
  if (kind === 'backdrop') {
    return data.backdrop?.file?.url ?? null;
  }
  if (kind === 'camera_direction') {
    return data.camera?.backdrop?.url ?? null;
  }
  const firstImg = data.generic?.files?.find((f) => f.mimeType?.startsWith('image/'));
  return firstImg?.url ?? null;
}

export function collectStorageKeysFromData(data: ContentAssetData): string[] {
  const keys = new Set<string>();
  const push = (file?: StoredMediaFile | null) => {
    if (file?.storageKey) keys.add(file.storageKey);
  };

  push(data.persona?.vrm);
  push(data.persona?.voice);
  push(data.persona?.illustration);
  for (const f of data.persona?.illustrations ?? []) push(f);

  push(data.vrm?.file);
  push(data.vrm?.previewImage);
  push(data.voice?.file);

  push(data.rig?.vrma);
  push(data.rig?.bvh);
  push(data.rig?.audio);
  push(data.rig?.video);
  push(data.rig?.rigData);
  push(data.rig?.thumbnail);

  push(data.backdrop?.file);
  push(data.camera?.backdrop);

  for (const f of data.generic?.files ?? []) push(f);

  return Array.from(keys);
}

export class ContentAsset {
  private readonly props: ContentAssetProps;

  constructor(props: ContentAssetProps) {
    this.props = {
      ...props,
      tags: [...props.tags],
      sourceJobIds: [...props.sourceJobIds],
    };
  }

  static create(params: {
    id: string;
    projectKey: string;
    kind: AssetKind;
    name: string;
    description?: string | null;
    tags?: string[] | null;
    thumbnailUrl?: string | null;
    sourceJobIds?: string[];
    data: ContentAssetData;
    now: Date;
  }): ContentAsset {
    const projectKey = normalizeProjectKey(params.projectKey);
    const name = validateAssetName(params.name);
    const description = normalizeDescription(params.description);
    const tags = normalizeTags(params.tags);
    const sourceJobIds = mergeUniqueStrings([], params.sourceJobIds ?? []);
    const thumbnailUrl = deriveThumbnailUrl(params.kind, params.data, params.thumbnailUrl);

    return new ContentAsset({
      id: params.id,
      projectKey,
      kind: params.kind,
      name,
      description,
      tags,
      thumbnailUrl,
      sourceJobIds,
      data: params.data,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  get id(): string {
    return this.props.id;
  }
  get projectKey(): string {
    return this.props.projectKey;
  }
  get kind(): AssetKind {
    return this.props.kind;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string {
    return this.props.description;
  }
  get tags(): string[] {
    return this.props.tags;
  }
  get thumbnailUrl(): string | null {
    return this.props.thumbnailUrl;
  }
  get sourceJobIds(): string[] {
    return this.props.sourceJobIds;
  }
  get data(): ContentAssetData {
    return this.props.data;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toProps(): ContentAssetProps {
    return {
      ...this.props,
      tags: [...this.props.tags],
      sourceJobIds: [...this.props.sourceJobIds],
    };
  }

  update(params: {
    name?: string;
    description?: string | null;
    tags?: string[];
    projectKey?: string;
    thumbnailUrl?: string | null;
    data?: ContentAssetData;
    now: Date;
  }): ContentAsset {
    const nextData = params.data ?? this.props.data;
    const nextThumbnail =
      params.thumbnailUrl !== undefined
        ? deriveThumbnailUrl(this.props.kind, nextData, params.thumbnailUrl)
        : deriveThumbnailUrl(this.props.kind, nextData, this.props.thumbnailUrl);

    return new ContentAsset({
      ...this.toProps(),
      projectKey:
        params.projectKey !== undefined
          ? normalizeProjectKey(params.projectKey)
          : this.props.projectKey,
      name: params.name !== undefined ? validateAssetName(params.name) : this.props.name,
      description:
        params.description !== undefined
          ? normalizeDescription(params.description)
          : this.props.description,
      tags: params.tags !== undefined ? normalizeTags(params.tags) : this.props.tags,
      thumbnailUrl: nextThumbnail,
      data: nextData,
      updatedAt: params.now,
    });
  }

  mergePersona(params: {
    patch: Partial<PersonaProfileAssetData>;
    appendIllustrations?: StoredMediaFile[];
    sourceJobId?: string | null;
    tags?: string[];
    description?: string | null;
    now: Date;
  }): ContentAsset {
    if (this.props.kind !== 'persona_profile') {
      throw new ValidationError('페르소나 프로필 타입 에셋에만 병합할 수 있습니다.');
    }

    const current = this.props.data.persona ?? {};
    const existingIllustrations = current.illustrations ?? [];
    const incomingIllustrations = params.appendIllustrations ?? [];
    const mergedIllustrations: StoredMediaFile[] = [...existingIllustrations];
    for (const img of incomingIllustrations) {
      if (!mergedIllustrations.some((e) => e.url === img.url || e.originalUrl === img.originalUrl)) {
        mergedIllustrations.push(img);
      }
    }

    const nextIllustration =
      params.patch.illustration !== undefined
        ? params.patch.illustration
        : current.illustration ?? mergedIllustrations[0] ?? null;

    if (
      nextIllustration &&
      !mergedIllustrations.some(
        (e) => e.url === nextIllustration.url || e.originalUrl === nextIllustration.originalUrl,
      )
    ) {
      mergedIllustrations.unshift(nextIllustration);
    }

    const mergedPersona: PersonaProfileAssetData = {
      ...current,
      ...(params.patch.personaId !== undefined ? { personaId: params.patch.personaId } : {}),
      ...(params.patch.personaName !== undefined ? { personaName: params.patch.personaName } : {}),
      ...(params.patch.baseTheme !== undefined ? { baseTheme: params.patch.baseTheme } : {}),
      ...(params.patch.vrm !== undefined ? { vrm: params.patch.vrm } : {}),
      ...(params.patch.voice !== undefined ? { voice: params.patch.voice } : {}),
      ...(params.patch.voiceMeta !== undefined ? { voiceMeta: params.patch.voiceMeta } : {}),
      illustration: nextIllustration,
      illustrations: mergedIllustrations,
      ...(params.patch.expressionsCount !== undefined
        ? { expressionsCount: params.patch.expressionsCount }
        : {}),
      ...(params.patch.springBonesCount !== undefined
        ? { springBonesCount: params.patch.springBonesCount }
        : {}),
      ...(params.patch.notes !== undefined
        ? { notes: params.patch.notes }
        : {}),
    };

    const nextData: ContentAssetData = {
      ...this.props.data,
      persona: mergedPersona,
    };

    const nextTags = params.tags
      ? normalizeTags([...this.props.tags, ...params.tags])
      : this.props.tags;
    const nextSourceJobIds = mergeUniqueStrings(this.props.sourceJobIds, [params.sourceJobId]);
    const nextDescription =
      params.description && !this.props.description
        ? normalizeDescription(params.description)
        : this.props.description;

    return new ContentAsset({
      ...this.toProps(),
      description: nextDescription,
      tags: nextTags,
      sourceJobIds: nextSourceJobIds,
      thumbnailUrl: deriveThumbnailUrl('persona_profile', nextData, nextIllustration?.url ?? this.props.thumbnailUrl),
      data: nextData,
      updatedAt: params.now,
    });
  }
}
