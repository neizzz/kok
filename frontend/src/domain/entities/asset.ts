import {
  extractHoloboxEmbed,
  extractRigViewer,
  extractTags,
  type ArtifactPayload,
  type HoloboxCameraTimeline,
  type HoloboxPersonaId,
  type HoloboxStageProductionSpec,
} from './artifact.ts';

export type AssetKind = 'persona_profile' | 'shorts_rig' | 'camera_direction' | 'other';

export interface StoredMediaFile {
  url: string;
  original_url: string;
  storage_key: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  label?: string | null;
  mirrored: boolean;
  mirror_error?: string | null;
}

export interface PersonaVoiceMeta {
  voice?: string | null;
  style_blend?: unknown;
  processing?: unknown;
  instruct?: string | null;
  recipe_url?: string | null;
  tts_engine?: string | null;
  speed?: number | null;
}

export interface PersonaProfileAssetData {
  persona_id?: string | null;
  persona_name?: string | null;
  base_theme?: HoloboxPersonaId | null;
  vrm?: StoredMediaFile | null;
  voice?: StoredMediaFile | null;
  voice_meta?: PersonaVoiceMeta | null;
  illustration?: StoredMediaFile | null;
  illustrations?: StoredMediaFile[];
  expressions_count?: number | null;
  spring_bones_count?: number | null;
  notes?: string;
}

export interface ShortsRigAssetData {
  vrma?: StoredMediaFile | null;
  bvh?: StoredMediaFile | null;
  audio?: StoredMediaFile | null;
  video?: StoredMediaFile | null;
  rig_data?: StoredMediaFile | null;
  thumbnail?: StoredMediaFile | null;
  duration_sec?: number | null;
  fps?: number | null;
  estimated_bpm?: number | null;
  has_body?: boolean;
  has_face?: boolean;
  body_detection_rate?: number | null;
  face_detection_rate?: number | null;
  source_url?: string | null;
}

export interface CameraDirectionAssetData {
  camera_timeline?: HoloboxCameraTimeline | null;
  stage_spec?: HoloboxStageProductionSpec | null;
  backdrop?: StoredMediaFile | null;
  base_theme?: HoloboxPersonaId | null;
  cue_count?: number;
}

export interface GenericAssetData {
  files?: StoredMediaFile[];
  body?: string;
  metadata?: Record<string, unknown>;
}

export interface ContentAsset {
  id: string;
  project_key: string;
  kind: AssetKind;
  name: string;
  description: string;
  tags: string[];
  thumbnail_url: string | null;
  source_job_ids: string[];
  data: {
    persona?: PersonaProfileAssetData | null;
    rig?: ShortsRigAssetData | null;
    camera?: CameraDirectionAssetData | null;
    generic?: GenericAssetData | null;
  };
  created_at: string;
  updated_at: string;
}

export interface MediaSourceInput {
  url: string;
  label?: string | null;
  mime_type?: string | null;
}

export interface CreateAssetInput {
  project_key: string;
  kind: AssetKind;
  name: string;
  description?: string;
  tags?: string[];
  thumbnail_url?: string | null;
  source_job_id?: string | null;
  persona?: {
    persona_id?: string | null;
    persona_name?: string | null;
    base_theme?: HoloboxPersonaId | null;
    vrm?: MediaSourceInput | null;
    voice?: MediaSourceInput | null;
    voice_meta?: PersonaVoiceMeta | null;
    illustration?: MediaSourceInput | null;
    illustrations?: MediaSourceInput[];
    expressions_count?: number | null;
    spring_bones_count?: number | null;
    notes?: string;
  } | null;
  rig?: {
    vrma?: MediaSourceInput | null;
    bvh?: MediaSourceInput | null;
    audio?: MediaSourceInput | null;
    video?: MediaSourceInput | null;
    rig_data?: MediaSourceInput | null;
    thumbnail?: MediaSourceInput | null;
    duration_sec?: number | null;
    fps?: number | null;
    estimated_bpm?: number | null;
    has_body?: boolean;
    has_face?: boolean;
    body_detection_rate?: number | null;
    face_detection_rate?: number | null;
    source_url?: string | null;
  } | null;
  camera?: {
    camera_timeline?: HoloboxCameraTimeline | null;
    stage_spec?: HoloboxStageProductionSpec | null;
    backdrop?: MediaSourceInput | null;
    base_theme?: HoloboxPersonaId | null;
    cue_count?: number;
  } | null;
  generic?: {
    files?: MediaSourceInput[];
    body?: string;
    metadata?: Record<string, unknown>;
  } | null;
}

export interface MergePersonaInput {
  persona_id?: string | null;
  persona_name?: string | null;
  base_theme?: HoloboxPersonaId | null;
  vrm?: MediaSourceInput | null;
  voice?: MediaSourceInput | null;
  voice_meta?: PersonaVoiceMeta | null;
  illustration?: MediaSourceInput | null;
  illustrations?: MediaSourceInput[];
  expressions_count?: number | null;
  spring_bones_count?: number | null;
  notes?: string;
  source_job_id?: string | null;
  tags?: string[];
  description?: string | null;
}

export interface UpdateAssetInput {
  name?: string;
  description?: string | null;
  tags?: string[];
  project_key?: string;
  clear_persona_slots?: Array<'vrm' | 'voice' | 'illustration'>;
}

export const ASSET_KIND_LABELS: Record<AssetKind, { label: string; shortLabel: string; description: string }> = {
  persona_profile: {
    label: '페르소나 프로필',
    shortLabel: '페르소나',
    description: '음성 · VRM 아바타 · 일러스트를 하나의 캐릭터 프로필로 영구 보관',
  },
  shorts_rig: {
    label: '쇼츠 리깅',
    shortLabel: '리깅',
    description: '추출된 VRMA 모션 · 오디오 · 뼈대/표정 리깅 데이터 영구 보관',
  },
  camera_direction: {
    label: '카메라·무대 연출',
    shortLabel: '카메라',
    description: '다중 카메라 타임라인 · 3D 무대 조명·파티클 · 백드롭 영구 보관',
  },
  other: {
    label: '기타 컨텐츠',
    shortLabel: '기타',
    description: '일반 미디어 파일 및 컨텐츠 아카이브',
  },
};

export interface StudioProjectSummary {
  key: string;
  name: string;
  description: string;
  iconPath: string | null;
  isBuiltin: boolean;
  hasLiveLab: boolean;
  totalCount: number;
  countsByKind: Record<AssetKind, number>;
  previewThumbnails: string[];
}

export const BUILTIN_STUDIO_PROJECTS: readonly {
  key: string;
  name: string;
  description: string;
  iconPath: string | null;
  hasLiveLab: boolean;
}[] = [
  {
    key: 'holobox',
    name: 'Holobox',
    description: '페르소나 프로필(VRM·음성·일러스트), 쇼츠 리깅, 카메라·무대 연출을 실시간 조합해 3D 무대에서 실험합니다.',
    iconPath: 'icons/projects/holobox.png',
    hasLiveLab: true,
  },
] as const;

export function normalizeStudioProjectKey(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9가-힣_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'holobox'
  );
}

export function buildStudioProjectDirectory(
  assets: ContentAsset[],
): StudioProjectSummary[] {
  const byKey = new Map<string, StudioProjectSummary>();

  const emptyCounts = (): Record<AssetKind, number> => ({
    persona_profile: 0,
    shorts_rig: 0,
    camera_direction: 0,
    other: 0,
  });

  for (const builtin of BUILTIN_STUDIO_PROJECTS) {
    byKey.set(builtin.key, {
      key: builtin.key,
      name: builtin.name,
      description: builtin.description,
      iconPath: builtin.iconPath,
      isBuiltin: true,
      hasLiveLab: builtin.hasLiveLab,
      totalCount: 0,
      countsByKind: emptyCounts(),
      previewThumbnails: [],
    });
  }

  for (const asset of assets) {
    const key = asset.project_key || 'holobox';
    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        key,
        name: key === 'holobox' ? 'Holobox' : key,
        description: '영구 저장된 컨텐츠 라이브러리',
        iconPath: null,
        isBuiltin: key === 'holobox',
        hasLiveLab: key === 'holobox',
        totalCount: 0,
        countsByKind: emptyCounts(),
        previewThumbnails: [],
      };
      byKey.set(key, entry);
    }
    entry.totalCount += 1;
    entry.countsByKind[asset.kind] = (entry.countsByKind[asset.kind] ?? 0) + 1;
    if (asset.thumbnail_url && entry.previewThumbnails.length < 4) {
      if (!entry.previewThumbnails.includes(asset.thumbnail_url)) {
        entry.previewThumbnails.push(asset.thumbnail_url);
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (a.isBuiltin !== b.isBuiltin) return a.isBuiltin ? -1 : 1;
    if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
    return a.name.localeCompare(b.name, 'ko');
  });
}

export interface IllustrationCandidate {
  url: string;
  label: string;
  index?: number;
}

export interface ExtractedAssetDraft {
  suggestedProjectKey: string;
  suggestedKind: AssetKind;
  name: string;
  description: string;
  tags: string[];
  persona: {
    personaId: string | null;
    personaName: string | null;
    baseTheme: HoloboxPersonaId;
    vrm: MediaSourceInput | null;
    voice: MediaSourceInput | null;
    voiceMeta: PersonaVoiceMeta | null;
    illustrations: IllustrationCandidate[];
    expressionsCount: number | null;
    springBonesCount: number | null;
    notes: string;
  };
  rig: {
    vrma: MediaSourceInput | null;
    bvh: MediaSourceInput | null;
    audio: MediaSourceInput | null;
    video: MediaSourceInput | null;
    rigData: MediaSourceInput | null;
    thumbnail: MediaSourceInput | null;
    durationSec: number | null;
    fps: number | null;
    estimatedBpm: number | null;
    hasBody: boolean;
    hasFace: boolean;
    bodyDetectionRate: number | null;
    faceDetectionRate: number | null;
    sourceUrl: string | null;
  };
  camera: {
    cameraTimeline: HoloboxCameraTimeline | null;
    stageSpec: HoloboxStageProductionSpec | null;
    backdrop: MediaSourceInput | null;
    baseTheme: HoloboxPersonaId;
    cueCount: number;
  };
  genericFiles: MediaSourceInput[];
}

function asNonEmptyString(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function asFiniteNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function toBaseTheme(val: unknown): HoloboxPersonaId {
  if (val === 'ttori' || val === 'bongpro' || val === 'vivi') return val;
  return 'vivi';
}

function cleanAutoAssetName(raw: string): string {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^\[[^\]]+\]\s*/, '').trim();
  return stripped || trimmed;
}

export function extractAssetDraftFromJob(params: {
  jobId: string;
  title: string;
  sourceName: string;
  projectName?: string | null;
  inputs?: Record<string, unknown>;
  artifact: ArtifactPayload | null | undefined;
}): ExtractedAssetDraft {
  const artifact = params.artifact;
  const meta = artifact?.metadata ?? {};
  const media = artifact?.media ?? [];
  const rigViewer = extractRigViewer(artifact);
  const holoboxEmbed = extractHoloboxEmbed(
    { title: params.title, source_name: params.sourceName, inputs: params.inputs },
    artifact,
  );

  const category = (asNonEmptyString(meta.category) ?? '').toLowerCase();
  const titleText = `${artifact?.title ?? ''} ${params.title}`.toLowerCase();

  // Extract VRM
  const vrmUrl =
    holoboxEmbed?.vrmUrl ??
    asNonEmptyString(meta.vrm_url) ??
    media.find((m) => /\.vrm(?:$|\?)/i.test(m.url))?.url ??
    null;

  // Extract Audio (used for persona voice OR rig audio)
  const audioMedia = media.find(
    (m) => m.type === 'audio' || /\.(?:mp3|wav|ogg|m4a)(?:$|\?)/i.test(m.url),
  );
  const audioUrl =
    rigViewer?.audioUrl ??
    holoboxEmbed?.audioUrl ??
    asNonEmptyString(meta.audio_url) ??
    audioMedia?.url ??
    null;

  // Extract Illustration candidates
  const illustrations: IllustrationCandidate[] = [];
  const seenImg = new Set<string>();
  const pushIllust = (url: string | null, label: string, index?: number) => {
    if (!url || seenImg.has(url)) return;
    seenImg.add(url);
    illustrations.push({ url, label, index });
  };

  if (Array.isArray(meta.variants)) {
    for (const v of meta.variants) {
      if (!v || typeof v !== 'object') continue;
      const obj = v as Record<string, unknown>;
      const url = asNonEmptyString(obj.url) ?? asNonEmptyString(obj.rgba_url);
      const idx = asFiniteNumber(obj.index) ?? undefined;
      const styleLabel = asNonEmptyString(obj.style_label);
      const label = [idx ? `시안 #${idx}` : '시안', styleLabel].filter(Boolean).join(' · ');
      pushIllust(url, label, idx);
    }
  }
  for (const m of media) {
    if (m.type === 'image' && m.url) {
      pushIllust(m.url, m.caption || '이미지');
    }
  }

  // Extract Voice Meta
  const hasVoiceMeta = Boolean(
    meta.voice || meta.style_blend || meta.voice_processing || meta.voice_instruct || meta.voice_recipe_url,
  );
  const voiceMeta: PersonaVoiceMeta | null = hasVoiceMeta
    ? {
        voice: asNonEmptyString(meta.voice),
        style_blend: meta.style_blend ?? null,
        processing: meta.voice_processing ?? null,
        instruct: asNonEmptyString(meta.voice_instruct),
        recipe_url: asNonEmptyString(meta.voice_recipe_url),
        tts_engine: asNonEmptyString(meta.tts_engine),
        speed: asFiniteNumber(meta.speed),
      }
    : null;

  // Extract Rig fields
  const vrmaUrl =
    rigViewer?.vrmaUrl ??
    holoboxEmbed?.vrmaUrl ??
    asNonEmptyString(meta.vrma_url) ??
    media.find((m) => /\.vrma(?:$|\?)/i.test(m.url))?.url ??
    null;
  const bvhUrl =
    rigViewer?.bvhUrl ??
    asNonEmptyString(meta.bvh_url) ??
    media.find((m) => /\.bvh(?:$|\?)/i.test(m.url))?.url ??
    null;
  const rigDataUrl = rigViewer?.rigDataUrl ?? asNonEmptyString(meta.rig_data_url) ?? null;
  const videoUrl =
    rigViewer?.videoUrl ??
    asNonEmptyString(meta.video_url) ??
    media.find((m) => m.type === 'video')?.url ??
    null;
  const rigThumbUrl =
    rigViewer?.thumbnailUrl ?? asNonEmptyString(meta.thumbnail_url) ?? illustrations[0]?.url ?? null;

  // Extract Camera / Stage fields
  const cameraTimeline = holoboxEmbed?.cameraTimeline ?? null;
  const stageSpec = holoboxEmbed?.stageProduction ?? null;
  const backdropUrl = holoboxEmbed?.backdropUrl ?? asNonEmptyString(meta.backdrop_url) ?? null;

  // Determine suggested kind
  let suggestedKind: AssetKind = 'other';
  if (rigViewer || (vrmaUrl && !cameraTimeline && !stageSpec)) {
    suggestedKind = 'shorts_rig';
  } else if (cameraTimeline || stageSpec || backdropUrl || category.includes('무대') || category.includes('연출') || category.includes('카메라')) {
    suggestedKind = 'camera_direction';
  } else if (
    vrmUrl ||
    Array.isArray(meta.variants) ||
    hasVoiceMeta ||
    category.includes('vrm') ||
    category.includes('외형') ||
    category.includes('보이스') ||
    category.includes('페르소나') ||
    category.includes('방송인') ||
    titleText.includes('페르소나') ||
    titleText.includes('vrm')
  ) {
    suggestedKind = 'persona_profile';
  }

  const personaId = asNonEmptyString(meta.persona_id);
  const personaName = asNonEmptyString(meta.persona_name);
  const baseTheme = toBaseTheme(
    holoboxEmbed?.theme ?? stageSpec?.baseTheme ?? holoboxEmbed?.persona ?? personaId,
  );

  const suggestedProjectKey = 'holobox';

  const cleanTags = extractTags(artifact, params.inputs, 6).map((t) => t.replace(/^#+/, ''));
  const rawBaseTitle =
    (suggestedKind === 'shorts_rig' ? rigViewer?.title : null) ||
    artifact?.title?.trim() ||
    params.title;
  const defaultName =
    suggestedKind === 'persona_profile' && personaName
      ? personaName
      : cleanAutoAssetName(rawBaseTitle);

  const genericFiles: MediaSourceInput[] = media
    .filter((m) => Boolean(m.url))
    .map((m) => ({ url: m.url, label: m.caption || null }));

  return {
    suggestedProjectKey,
    suggestedKind,
    name: defaultName,
    description: '',
    tags: cleanTags,
    persona: {
      personaId,
      personaName,
      baseTheme,
      vrm: vrmUrl ? { url: vrmUrl, label: personaName || personaId || 'VRM 아바타', mime_type: 'model/gltf-binary' } : null,
      voice:
        audioUrl && (suggestedKind === 'persona_profile' || hasVoiceMeta || Boolean(audioMedia))
          ? { url: audioUrl, label: audioMedia?.caption || '보이스 샘플' }
          : null,
      voiceMeta,
      illustrations,
      expressionsCount: asFiniteNumber(meta.expressions_count),
      springBonesCount: asFiniteNumber(meta.spring_bones_count),
      notes: (artifact?.body ?? '').slice(0, 4000),
    },
    rig: {
      vrma: vrmaUrl ? { url: vrmaUrl, label: 'VRMA 모션', mime_type: 'model/gltf-binary' } : null,
      bvh: bvhUrl ? { url: bvhUrl, label: 'BVH 모션' } : null,
      audio: audioUrl ? { url: audioUrl, label: '리깅 오디오' } : null,
      video: videoUrl ? { url: videoUrl, label: '원본 쇼츠 영상' } : null,
      rigData: rigDataUrl ? { url: rigDataUrl, label: '리깅 데이터 JSON', mime_type: 'application/json' } : null,
      thumbnail: rigThumbUrl ? { url: rigThumbUrl, label: '썸네일' } : null,
      durationSec: rigViewer?.durationSec ?? asFiniteNumber(meta.duration_sec),
      fps: rigViewer?.fps ?? asFiniteNumber(meta.fps),
      estimatedBpm: rigViewer?.estimatedBpm ?? asFiniteNumber(meta.estimated_bpm),
      hasBody: rigViewer?.hasBody ?? (meta.has_body !== false),
      hasFace: rigViewer?.hasFace ?? (meta.has_face !== false),
      bodyDetectionRate: rigViewer?.bodyDetectionRate ?? asFiniteNumber(meta.body_detection_rate),
      faceDetectionRate: rigViewer?.faceDetectionRate ?? asFiniteNumber(meta.face_detection_rate),
      sourceUrl: rigViewer?.sourceUrl ?? asNonEmptyString(meta.source_url),
    },
    camera: {
      cameraTimeline,
      stageSpec,
      backdrop: backdropUrl ? { url: backdropUrl, label: '무대 백드롭', mime_type: 'image/png' } : null,
      baseTheme,
      cueCount: cameraTimeline?.cues?.length ?? 0,
    },
    genericFiles,
  };
}

export function summarizeAssetMirrorStatus(asset: ContentAsset): {
  totalFiles: number;
  mirroredFiles: number;
  fallbackFiles: number;
} {
  const files: StoredMediaFile[] = [];
  const push = (f?: StoredMediaFile | null) => {
    if (f) files.push(f);
  };
  push(asset.data.persona?.vrm);
  push(asset.data.persona?.voice);
  push(asset.data.persona?.illustration);
  for (const extra of asset.data.persona?.illustrations ?? []) {
    if (!files.some((f) => f.url === extra.url)) files.push(extra);
  }
  push(asset.data.rig?.vrma);
  push(asset.data.rig?.bvh);
  push(asset.data.rig?.audio);
  push(asset.data.rig?.video);
  push(asset.data.rig?.rig_data);
  push(asset.data.rig?.thumbnail);
  push(asset.data.camera?.backdrop);
  for (const g of asset.data.generic?.files ?? []) push(g);

  const mirroredFiles = files.filter((f) => f.mirrored).length;
  return {
    totalFiles: files.length,
    mirroredFiles,
    fallbackFiles: files.length - mirroredFiles,
  };
}

export interface HoloboxLiveComposition {
  personaId: HoloboxPersonaId;
  theme: HoloboxPersonaId;
  vrmUrl: string | null;
  avatarLabel: string;
  voiceUrl: string | null;
  illustrationUrl: string | null;
  vrmaUrl: string | null;
  rigAudioUrl: string | null;
  cameraTimeline: HoloboxCameraTimeline | null;
  stageSpec: HoloboxStageProductionSpec | null;
  backdropUrl: string | null;
}

export function resolveHoloboxLiveComposition(params: {
  personaAsset: ContentAsset | null;
  builtinPersona: HoloboxPersonaId;
  rigAsset: ContentAsset | null;
  cameraAsset: ContentAsset | null;
  themeOverride: HoloboxPersonaId | null;
}): HoloboxLiveComposition {
  const pData = params.personaAsset?.data.persona ?? null;
  const rData = params.rigAsset?.data.rig ?? null;
  const cData = params.cameraAsset?.data.camera ?? null;

  const validPersonaId: HoloboxPersonaId =
    pData?.persona_id === 'ttori' || pData?.persona_id === 'bongpro' || pData?.persona_id === 'vivi'
      ? pData.persona_id
      : pData?.base_theme ?? params.builtinPersona;

  const theme: HoloboxPersonaId =
    params.themeOverride ??
    cData?.base_theme ??
    (cData?.stage_spec?.baseTheme as HoloboxPersonaId | undefined) ??
    pData?.base_theme ??
    validPersonaId;

  return {
    personaId: validPersonaId,
    theme,
    vrmUrl: pData?.vrm?.url ?? null,
    avatarLabel: pData?.persona_name || params.personaAsset?.name || validPersonaId,
    voiceUrl: pData?.voice?.url ?? null,
    illustrationUrl: pData?.illustration?.url ?? pData?.illustrations?.[0]?.url ?? null,
    vrmaUrl: rData?.vrma?.url ?? null,
    rigAudioUrl: rData?.audio?.url ?? null,
    cameraTimeline: cData?.camera_timeline ?? null,
    stageSpec: cData?.stage_spec ?? null,
    backdropUrl: cData?.backdrop?.url ?? null,
  };
}
