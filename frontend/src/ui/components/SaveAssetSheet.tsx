import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Camera,
  Check,
  FileArchive,
  FileText,
  GitMerge,
  HardDriveDownload,
  Image as ImageIcon,
  Loader2,
  Mic,
  Music,
  Plus,
  Sparkles,
  User,
} from 'lucide-react';
import type { ArtifactPayload, HoloboxPersonaId } from '../../domain/entities/artifact.ts';
import {
  ASSET_KIND_LABELS,
  BUILTIN_STUDIO_PROJECTS,
  extractAssetDraftFromJob,
  type AssetKind,
  type ContentAsset,
  type CreateAssetInput,
  type MergePersonaInput,
} from '../../domain/entities/asset.ts';
import type { Job } from '../../domain/entities/job.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { BottomSheet } from './BottomSheet.tsx';
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from './buttonStyles.ts';

interface SaveAssetSheetProps {
  open: boolean;
  onClose: () => void;
  job: Pick<Job, 'id' | 'title' | 'source_name' | 'inputs'> | null;
  artifact?: ArtifactPayload | null;
  projectName?: string | null;
  onSaved?: (asset: ContentAsset) => void;
}

const KIND_ICONS: Record<AssetKind, typeof User> = {
  persona_profile: User,
  vrm: Box,
  voice: Mic,
  prompt: FileText,
  shorts_rig: Music,
  backdrop: ImageIcon,
  camera_direction: Camera,
  other: FileArchive,
};

const THEME_OPTIONS: Array<{ id: HoloboxPersonaId; label: string }> = [
  { id: 'vivi', label: '비비 (하늘)' },
  { id: 'ttori', label: '또리 (노을)' },
  { id: 'bongpro', label: '봉프로 (밤바다)' },
];

export function SaveAssetSheet({
  open,
  onClose,
  job,
  artifact: providedArtifact,
  projectName,
  onSaved,
}: SaveAssetSheetProps) {
  const qc = useQueryClient();
  const { useCases } = useAppServices();

  const { data: fetchedDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['job', job?.id],
    queryFn: () => useCases.jobs.getJobDetail(job!.id),
    enabled: open && Boolean(job?.id) && !providedArtifact,
    staleTime: 10_000,
  });

  const resolvedArtifact = useMemo<ArtifactPayload | null>(() => {
    if (providedArtifact) return providedArtifact;
    if (!fetchedDetail) return null;
    if (fetchedDetail.final_artifact) return fetchedDetail.final_artifact;
    const latestCp = fetchedDetail.checkpoints[0];
    return latestCp?.decision?.edited_artifact ?? latestCp?.artifact ?? null;
  }, [providedArtifact, fetchedDetail]);

  const draft = useMemo(() => {
    if (!job) return null;
    return extractAssetDraftFromJob({
      jobId: job.id,
      title: job.title,
      sourceName: job.source_name,
      projectName,
      inputs: job.inputs,
      artifact: resolvedArtifact,
    });
  }, [job, projectName, resolvedArtifact]);

  const { data: allStudioAssets = [] } = useQuery({
    queryKey: ['assets'],
    queryFn: () => useCases.assets.listAssets(),
    enabled: open,
    staleTime: 10_000,
  });

  const [projectKey, setProjectKey] = useState('holobox');
  const [selectedKind, setSelectedKind] = useState<AssetKind>('other');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [promptContent, setPromptContent] = useState('');

  // Persona-specific state
  const [personaSaveMode, setPersonaSaveMode] = useState<'create' | 'merge'>('create');
  const [mergeTargetId, setMergeTargetId] = useState<string>('');
  const [personaBaseTheme, setPersonaBaseTheme] = useState<HoloboxPersonaId>('vivi');
  const [includeVrm, setIncludeVrm] = useState(true);
  const [includeVoice, setIncludeVoice] = useState(true);
  const [includeIllustration, setIncludeIllustration] = useState(true);
  const [selectedIllustUrl, setSelectedIllustUrl] = useState<string | null>(null);
  const [includeAllIllusts, setIncludeAllIllusts] = useState(false);

  // Rig-specific state
  const [includeRigVrma, setIncludeRigVrma] = useState(true);
  const [includeRigAudio, setIncludeRigAudio] = useState(true);
  const [includeRigData, setIncludeRigData] = useState(true);
  const [includeRigThumb, setIncludeRigThumb] = useState(true);
  const [includeRigVideo, setIncludeRigVideo] = useState(false);
  const [includeRigBvh, setIncludeRigBvh] = useState(false);

  // Camera-specific state
  const [includeBackdrop, setIncludeBackdrop] = useState(true);
  const [cameraBaseTheme, setCameraBaseTheme] = useState<HoloboxPersonaId>('vivi');

  const kind: AssetKind = selectedKind;

  const { data: existingPersonas = [] } = useQuery({
    queryKey: ['assets', projectKey, 'persona_profile'],
    queryFn: () => useCases.assets.listAssets({ projectKey, kind: 'persona_profile' }),
    enabled: open && kind === 'persona_profile',
    staleTime: 5000,
  });

  useEffect(() => {
    if (!open || !draft) return;
    setProjectKey(draft.suggestedProjectKey);
    setSelectedKind(draft.suggestedKind);
    setName(draft.name);
    setDescription(draft.description);
    setTagsText(draft.tags.join(', '));
    setPromptContent(draft.prompt.content);
    setPersonaSaveMode('create');
    setMergeTargetId('');
    setPersonaBaseTheme(draft.persona.baseTheme);
    setIncludeVrm(Boolean(draft.persona.vrm));
    setIncludeVoice(Boolean(draft.persona.voice));
    setIncludeIllustration(draft.persona.illustrations.length > 0);
    setSelectedIllustUrl(draft.persona.illustrations[0]?.url ?? null);
    setIncludeAllIllusts(false);
    setIncludeRigVrma(Boolean(draft.rig.vrma));
    setIncludeRigAudio(Boolean(draft.rig.audio));
    setIncludeRigData(Boolean(draft.rig.rigData));
    setIncludeRigThumb(Boolean(draft.rig.thumbnail));
    setIncludeRigVideo(false);
    setIncludeRigBvh(false);
    setIncludeBackdrop(Boolean(draft.camera.backdrop));
    setCameraBaseTheme(draft.camera.baseTheme);
  }, [open, draft]);

  useEffect(() => {
    if (!open || kind !== 'persona_profile' || existingPersonas.length === 0) return;
    if (mergeTargetId && existingPersonas.some((p) => p.id === mergeTargetId)) return;
    const matched = existingPersonas.find((p) => {
      const pid = p.data.persona?.persona_id?.toLowerCase();
      const draftPid = draft?.persona.personaId?.toLowerCase();
      if (pid && draftPid && pid === draftPid) return true;
      const pname = p.name.trim().toLowerCase();
      const draftPname = draft?.persona.personaName?.trim().toLowerCase();
      return Boolean(draftPname && pname === draftPname);
    });
    setMergeTargetId(matched?.id ?? existingPersonas[0]?.id ?? '');
  }, [open, kind, existingPersonas, mergeTargetId, draft]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of BUILTIN_STUDIO_PROJECTS) {
      map.set(b.key, b.name);
    }
    for (const a of allStudioAssets) {
      if (a.project_key && !map.has(a.project_key)) {
        map.set(a.project_key, a.project_key);
      }
    }
    if (projectKey && !map.has(projectKey)) {
      map.set(projectKey, projectKey);
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [allStudioAssets, projectKey]);

  const createMut = useMutation({
    mutationFn: (payload: CreateAssetInput) => useCases.assets.createAsset(payload),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['assets'] });
      onSaved?.(saved);
      onClose();
    },
  });

  const mergeMut = useMutation({
    mutationFn: (params: { assetId: string; payload: MergePersonaInput }) =>
      useCases.assets.mergePersona(params.assetId, params.payload),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['assets'] });
      onSaved?.(saved);
      onClose();
    },
  });

  const isSaving = createMut.isPending || mergeMut.isPending;

  const parsedTags = tagsText
    .split(/[,，]/)
    .map((t) => t.trim().replace(/^#+/, ''))
    .filter(Boolean);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!job || !draft) return;

    if (kind === 'persona_profile') {
      const pickedPrimary =
        includeIllustration && selectedIllustUrl
          ? draft.persona.illustrations.find((i) => i.url === selectedIllustUrl) ??
            draft.persona.illustrations[0] ??
            null
          : null;
      const extraIllusts =
        includeIllustration && includeAllIllusts
          ? draft.persona.illustrations.map((i) => ({ url: i.url, label: i.label }))
          : pickedPrimary
            ? [{ url: pickedPrimary.url, label: pickedPrimary.label }]
            : [];

      const personaPayload = {
        persona_id: draft.persona.personaId,
        persona_name: draft.persona.personaName || name.trim() || null,
        base_theme: personaBaseTheme,
        vrm: includeVrm && draft.persona.vrm ? draft.persona.vrm : undefined,
        voice: includeVoice && draft.persona.voice ? draft.persona.voice : undefined,
        voice_meta: includeVoice ? draft.persona.voiceMeta : undefined,
        illustration: pickedPrimary ? { url: pickedPrimary.url, label: pickedPrimary.label } : undefined,
        illustrations: extraIllusts.length > 0 ? extraIllusts : undefined,
        expressions_count: includeVrm ? draft.persona.expressionsCount : undefined,
        spring_bones_count: includeVrm ? draft.persona.springBonesCount : undefined,
        notes: draft.persona.notes || undefined,
      };

      if (personaSaveMode === 'merge' && mergeTargetId) {
        mergeMut.mutate({
          assetId: mergeTargetId,
          payload: {
            ...personaPayload,
            source_job_id: job.id,
            tags: parsedTags,
            description: description.trim() || null,
          },
        });
        return;
      }

      createMut.mutate({
        project_key: projectKey,
        kind: 'persona_profile',
        name: name.trim() || draft.name,
        description: description.trim(),
        tags: parsedTags,
        source_job_id: job.id,
        persona: {
          ...personaPayload,
          vrm: personaPayload.vrm ?? null,
          voice: personaPayload.voice ?? null,
          voice_meta: personaPayload.voice_meta ?? null,
          illustration: personaPayload.illustration ?? null,
          illustrations: personaPayload.illustrations ?? [],
        },
      });
      return;
    }

    if (kind === 'vrm') {
      createMut.mutate({
        project_key: projectKey,
        kind: 'vrm',
        name: name.trim() || draft.name,
        description: description.trim(),
        tags: parsedTags,
        source_job_id: job.id,
        vrm: {
          file: draft.vrm.file,
          preview_image: draft.vrm.previewImage,
          persona_id: draft.vrm.personaId,
          persona_name: draft.vrm.personaName || name.trim() || null,
          base_theme: personaBaseTheme,
          expressions_count: draft.vrm.expressionsCount,
          spring_bones_count: draft.vrm.springBonesCount,
        },
      });
      return;
    }

    if (kind === 'voice') {
      createMut.mutate({
        project_key: projectKey,
        kind: 'voice',
        name: name.trim() || draft.name,
        description: description.trim(),
        tags: parsedTags,
        source_job_id: job.id,
        voice: {
          file: draft.voice.file,
          voice_meta: draft.voice.voiceMeta,
          persona_id: draft.voice.personaId,
          persona_name: draft.voice.personaName || name.trim() || null,
        },
      });
      return;
    }

    if (kind === 'prompt') {
      createMut.mutate({
        project_key: projectKey,
        kind: 'prompt',
        name: name.trim() || draft.name,
        description: description.trim(),
        tags: parsedTags,
        source_job_id: job.id,
        prompt: {
          content: promptContent.trim(),
          persona_id: draft.prompt.personaId,
          persona_name: draft.prompt.personaName || name.trim() || null,
          base_theme: personaBaseTheme,
        },
      });
      return;
    }

    if (kind === 'backdrop') {
      createMut.mutate({
        project_key: projectKey,
        kind: 'backdrop',
        name: name.trim() || draft.name,
        description: description.trim(),
        tags: parsedTags,
        source_job_id: job.id,
        backdrop: {
          file: draft.backdrop.file,
          base_theme: cameraBaseTheme,
          stage_spec: draft.backdrop.stageSpec,
        },
      });
      return;
    }

    if (kind === 'shorts_rig') {
      createMut.mutate({
        project_key: projectKey,
        kind: 'shorts_rig',
        name: name.trim() || draft.name,
        description: description.trim(),
        tags: parsedTags,
        source_job_id: job.id,
        rig: {
          vrma: includeRigVrma ? draft.rig.vrma : null,
          bvh: includeRigBvh ? draft.rig.bvh : null,
          audio: includeRigAudio ? draft.rig.audio : null,
          video: includeRigVideo ? draft.rig.video : null,
          rig_data: includeRigData ? draft.rig.rigData : null,
          thumbnail: includeRigThumb ? draft.rig.thumbnail : null,
          duration_sec: draft.rig.durationSec,
          fps: draft.rig.fps,
          estimated_bpm: draft.rig.estimatedBpm,
          has_body: draft.rig.hasBody,
          has_face: draft.rig.hasFace,
          body_detection_rate: draft.rig.bodyDetectionRate,
          face_detection_rate: draft.rig.faceDetectionRate,
          source_url: draft.rig.sourceUrl,
        },
      });
      return;
    }

    if (kind === 'camera_direction') {
      createMut.mutate({
        project_key: projectKey,
        kind: 'camera_direction',
        name: name.trim() || draft.name,
        description: description.trim(),
        tags: parsedTags,
        source_job_id: job.id,
        camera: {
          camera_timeline: draft.camera.cameraTimeline,
          stage_spec: draft.camera.stageSpec,
          backdrop: includeBackdrop ? draft.camera.backdrop : null,
          base_theme: cameraBaseTheme,
          cue_count: draft.camera.cueCount,
        },
      });
      return;
    }

    createMut.mutate({
      project_key: projectKey,
      kind: 'other',
      name: name.trim() || draft.name,
      description: description.trim(),
      tags: parsedTags,
      source_job_id: job.id,
      generic: {
        files: draft.genericFiles,
        body: resolvedArtifact?.body ?? '',
        metadata: resolvedArtifact?.metadata ?? {},
      },
    });
  };

  const KindIcon = KIND_ICONS[kind];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <HardDriveDownload className="w-4 h-4 text-gold-deep" />
          에셋 영구 저장
        </span>
      }
    >
      {isLoadingDetail || !draft ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted">
          <Loader2 className="w-4 h-4 animate-spin" />
          컨텐츠 정보를 분석하는 중...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Selectable asset type + project */}
          <div className="space-y-2.5 rounded-lg border border-gold-line bg-gold-tint/50 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-charcoal border border-gold-line text-gold-deep shrink-0">
                  <KindIcon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-gold-deep">저장할 에셋 타입</div>
                  <div className="text-xs font-bold text-paper">{ASSET_KIND_LABELS[kind].label}</div>
                </div>
              </div>

              <select
                aria-label="대상 프로젝트"
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value)}
                className="rounded-md border border-line-soft bg-charcoal px-2.5 py-1.5 text-xs font-semibold text-paper focus:border-gold focus:outline-none"
              >
                {projectOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {draft.availableKinds.length > 1 && (
              <div className="flex items-center gap-1 flex-wrap pt-1 border-t border-gold-line/60">
                {draft.availableKinds.map((candidate) => (
                  <button
                    key={candidate}
                    type="button"
                    onClick={() => setSelectedKind(candidate)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                      selectedKind === candidate
                        ? 'bg-gold text-ink'
                        : 'bg-white/80 text-paper hover:bg-charcoal border border-line'
                    }`}
                  >
                    {ASSET_KIND_LABELS[candidate].shortLabel}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Persona Create vs Merge */}
          {kind === 'persona_profile' && existingPersonas.length > 0 && (
            <div className="space-y-2 rounded-lg border border-line bg-cream/70 p-3">
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-soft/80 border border-line">
                <button
                  type="button"
                  onClick={() => setPersonaSaveMode('create')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                    personaSaveMode === 'create'
                      ? 'bg-gold text-ink'
                      : 'text-muted hover:text-paper'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  새 페르소나 생성
                </button>
                <button
                  type="button"
                  onClick={() => setPersonaSaveMode('merge')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                    personaSaveMode === 'merge'
                      ? 'bg-gold text-ink'
                      : 'text-muted hover:text-paper'
                  }`}
                >
                  <GitMerge className="w-3 h-3" />
                  기존 페르소나에 병합
                </button>
              </div>

              {personaSaveMode === 'merge' && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {existingPersonas.map((p) => {
                    const selected = mergeTargetId === p.id;
                    const pd = p.data.persona;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setMergeTargetId(p.id)}
                        className={`w-full flex items-center gap-2.5 p-2 rounded-lg border text-left transition-colors ${
                          selected
                            ? 'border-gold-deep bg-gold-tint/70'
                            : 'border-line bg-charcoal hover:border-line-soft'
                        }`}
                      >
                        {p.thumbnail_url ? (
                          <img
                            src={p.thumbnail_url}
                            alt={p.name}
                            className="w-9 h-9 rounded-md object-cover border border-line shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-md bg-soft flex items-center justify-center shrink-0">
                            <User className="w-4 h-4 text-muted" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-paper truncate">{p.name}</div>
                          <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                pd?.vrm ? 'bg-olive-tint text-olive' : 'bg-soft text-faint'
                              }`}
                            >
                              VRM
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                pd?.voice ? 'bg-olive-tint text-olive' : 'bg-soft text-faint'
                              }`}
                            >
                              음성
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                pd?.illustration ? 'bg-olive-tint text-olive' : 'bg-soft text-faint'
                              }`}
                            >
                              일러스트
                            </span>
                          </div>
                        </div>
                        {selected && <Check className="w-4 h-4 text-gold-deep shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Auto-filled editable asset name & optional tags/description */}
          {(kind !== 'persona_profile' || personaSaveMode === 'create') && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-paper mb-1">에셋명</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="자동 입력된 에셋명을 수정할 수 있습니다"
                  className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-paper mb-1">
                    태그 (쉼표 구분)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="Holobox, 댄스, 비비"
                    className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-paper mb-1">
                    메모 (선택)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="간단한 설명"
                    className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Kind-specific asset picker */}
          {kind === 'persona_profile' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-paper">감지된 페르소나 구성 요소</span>
                <select
                  aria-label="기본 무대 테마"
                  value={personaBaseTheme}
                  onChange={(e) => setPersonaBaseTheme(e.target.value as HoloboxPersonaId)}
                  className="rounded border border-line bg-charcoal px-2 py-1 text-[11px] font-medium text-paper"
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      기본 테마: {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeVrm && Boolean(draft.persona.vrm)}
                    disabled={!draft.persona.vrm}
                    onChange={(e) => setIncludeVrm(e.target.checked)}
                    className="rounded border-line"
                  />
                  <Sparkles className="w-3.5 h-3.5 text-gold-deep shrink-0" />
                  <span className={draft.persona.vrm ? 'text-paper font-medium' : 'text-faint'}>
                    VRM 아바타 {draft.persona.vrm ? '(감지됨)' : '(없음)'}
                  </span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeVoice && Boolean(draft.persona.voice)}
                    disabled={!draft.persona.voice}
                    onChange={(e) => setIncludeVoice(e.target.checked)}
                    className="rounded border-line"
                  />
                  <Mic className="w-3.5 h-3.5 text-teal shrink-0" />
                  <span className={draft.persona.voice ? 'text-paper font-medium' : 'text-faint'}>
                    음성 샘플
                    {draft.persona.voice
                      ? draft.persona.voiceMeta?.voice
                        ? ` (${draft.persona.voiceMeta.voice})`
                        : ' (감지됨)'
                      : ' (없음)'}
                  </span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeIllustration && draft.persona.illustrations.length > 0}
                    disabled={draft.persona.illustrations.length === 0}
                    onChange={(e) => setIncludeIllustration(e.target.checked)}
                    className="rounded border-line"
                  />
                  <ImageIcon className="w-3.5 h-3.5 text-olive shrink-0" />
                  <span
                    className={
                      draft.persona.illustrations.length > 0 ? 'text-paper font-medium' : 'text-faint'
                    }
                  >
                    일러스트{' '}
                    {draft.persona.illustrations.length > 0
                      ? `(${draft.persona.illustrations.length}장 중 선택)`
                      : '(없음)'}
                  </span>
                </label>
              </div>

              {includeIllustration && draft.persona.illustrations.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {draft.persona.illustrations.map((img, idx) => {
                      const active = selectedIllustUrl === img.url;
                      return (
                        <button
                          key={`${img.url}-${idx}`}
                          type="button"
                          onClick={() => setSelectedIllustUrl(img.url)}
                          className={`relative rounded-lg overflow-hidden border-2 transition-all ${
                            active ? 'border-gold-deep ring-2 ring-gold/40' : 'border-line'
                          }`}
                        >
                          <img
                            src={img.url}
                            alt={img.label}
                            className="w-full aspect-square object-cover bg-soft"
                          />
                          <div className="px-1 py-0.5 bg-ink/80 text-[10px] text-paper truncate">
                            {img.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {draft.persona.illustrations.length > 1 && (
                    <label className="flex items-center gap-1.5 text-[11px] text-muted">
                      <input
                        type="checkbox"
                        checked={includeAllIllusts}
                        onChange={(e) => setIncludeAllIllusts(e.target.checked)}
                      />
                      나머지 시안 이미지도 프로필 갤러리에 함께 보관
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {kind === 'shorts_rig' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-paper">감지된 쇼츠 리깅 파일</span>
                <span className="text-[11px] text-muted">
                  {[
                    draft.rig.estimatedBpm ? `${Math.round(draft.rig.estimatedBpm)} BPM` : null,
                    draft.rig.durationSec ? `${draft.rig.durationSec.toFixed(1)}초` : null,
                    draft.rig.fps ? `${draft.rig.fps}fps` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '메타정보 없음'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeRigVrma && Boolean(draft.rig.vrma)}
                    disabled={!draft.rig.vrma}
                    onChange={(e) => setIncludeRigVrma(e.target.checked)}
                  />
                  <span className={draft.rig.vrma ? 'text-paper font-medium' : 'text-faint'}>
                    VRMA 모션
                  </span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeRigAudio && Boolean(draft.rig.audio)}
                    disabled={!draft.rig.audio}
                    onChange={(e) => setIncludeRigAudio(e.target.checked)}
                  />
                  <span className={draft.rig.audio ? 'text-paper font-medium' : 'text-faint'}>
                    사운드 오디오
                  </span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeRigThumb && Boolean(draft.rig.thumbnail)}
                    disabled={!draft.rig.thumbnail}
                    onChange={(e) => setIncludeRigThumb(e.target.checked)}
                  />
                  <span className={draft.rig.thumbnail ? 'text-paper font-medium' : 'text-faint'}>
                    썸네일
                  </span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeRigData && Boolean(draft.rig.rigData)}
                    disabled={!draft.rig.rigData}
                    onChange={(e) => setIncludeRigData(e.target.checked)}
                  />
                  <span className={draft.rig.rigData ? 'text-paper font-medium' : 'text-faint'}>
                    리깅 JSON
                  </span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeRigVideo && Boolean(draft.rig.video)}
                    disabled={!draft.rig.video}
                    onChange={(e) => setIncludeRigVideo(e.target.checked)}
                  />
                  <span className={draft.rig.video ? 'text-paper font-medium' : 'text-faint'}>
                    원본 영상(MP4)
                  </span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeRigBvh && Boolean(draft.rig.bvh)}
                    disabled={!draft.rig.bvh}
                    onChange={(e) => setIncludeRigBvh(e.target.checked)}
                  />
                  <span className={draft.rig.bvh ? 'text-paper font-medium' : 'text-faint'}>
                    BVH 모션
                  </span>
                </label>
              </div>
            </div>
          )}

          {kind === 'camera_direction' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-paper">감지된 카메라·무대 연출</span>
                <select
                  aria-label="무대 기본 테마"
                  value={cameraBaseTheme}
                  onChange={(e) => setCameraBaseTheme(e.target.value as HoloboxPersonaId)}
                  className="rounded border border-line bg-charcoal px-2 py-1 text-[11px] font-medium text-paper"
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      테마: {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-charcoal border border-line font-semibold text-paper">
                  카메라 타임라인: {draft.camera.cueCount}컷
                </span>
                <span className="px-2 py-0.5 rounded bg-charcoal border border-line font-semibold text-paper">
                  무대 조명·파티클: {draft.camera.stageSpec ? '포함' : '없음'}
                </span>
              </div>
              {draft.camera.backdrop && (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeBackdrop}
                      onChange={(e) => setIncludeBackdrop(e.target.checked)}
                    />
                    <span className="font-medium text-paper">무대 백드롭 이미지 함께 영구 보관</span>
                  </label>
                  {includeBackdrop && (
                    <img
                      src={draft.camera.backdrop.url}
                      alt="무대 백드롭 미리보기"
                      className="w-full max-h-36 object-cover rounded-lg border border-line"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {kind === 'vrm' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-paper">감지된 VRM 아바타</span>
                <select
                  aria-label="기본 무대 테마"
                  value={personaBaseTheme}
                  onChange={(e) => setPersonaBaseTheme(e.target.value as HoloboxPersonaId)}
                  className="rounded border border-line bg-charcoal px-2 py-1 text-[11px] font-medium text-paper"
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      기본 테마: {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-charcoal border border-line font-semibold text-paper">
                  파일: {draft.vrm.file ? '감지됨 (.vrm)' : '없음'}
                </span>
                {draft.vrm.expressionsCount != null && (
                  <span className="px-2 py-0.5 rounded bg-charcoal border border-line text-paper">
                    표정 {draft.vrm.expressionsCount}종
                  </span>
                )}
                {draft.vrm.springBonesCount != null && (
                  <span className="px-2 py-0.5 rounded bg-charcoal border border-line text-paper">
                    SpringBone {draft.vrm.springBonesCount}그룹
                  </span>
                )}
              </div>
              {draft.vrm.previewImage && (
                <img
                  src={draft.vrm.previewImage.url}
                  alt="VRM 프리뷰"
                  className="w-24 h-24 object-cover rounded-lg border border-line"
                />
              )}
            </div>
          )}

          {kind === 'voice' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 space-y-2 text-xs">
              <div className="font-bold text-paper">감지된 목소리(보이스) 에셋</div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-charcoal border border-line font-semibold text-paper">
                  오디오: {draft.voice.file ? '감지됨' : '없음'}
                </span>
                {draft.voice.voiceMeta?.voice && (
                  <span className="px-2 py-0.5 rounded bg-charcoal border border-line text-paper">
                    보이스: {draft.voice.voiceMeta.voice}
                  </span>
                )}
                {draft.voice.voiceMeta?.tts_engine && (
                  <span className="px-2 py-0.5 rounded bg-charcoal border border-line text-paper">
                    엔진: {draft.voice.voiceMeta.tts_engine}
                  </span>
                )}
              </div>
              {draft.voice.file?.url && (
                <audio src={draft.voice.file.url} controls className="w-full h-9" />
              )}
            </div>
          )}

          {kind === 'prompt' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-paper">페르소나 프롬프트 내용</span>
                <select
                  aria-label="기본 무대 테마"
                  value={personaBaseTheme}
                  onChange={(e) => setPersonaBaseTheme(e.target.value as HoloboxPersonaId)}
                  className="rounded border border-line bg-charcoal px-2 py-1 text-[11px] font-medium text-paper"
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      기본 테마: {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={7}
                value={promptContent}
                onChange={(e) => setPromptContent(e.target.value)}
                placeholder="페르소나 성격·말투·세계관 프롬프트를 입력하거나 수정하세요"
                className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper font-mono focus:border-gold focus:outline-none"
              />
            </div>
          )}

          {kind === 'backdrop' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-paper">감지된 무대 배경 이미지</span>
                <select
                  aria-label="무대 기본 테마"
                  value={cameraBaseTheme}
                  onChange={(e) => setCameraBaseTheme(e.target.value as HoloboxPersonaId)}
                  className="rounded border border-line bg-charcoal px-2 py-1 text-[11px] font-medium text-paper"
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      테마: {t.label}
                    </option>
                  ))}
                </select>
              </div>
              {draft.backdrop.file?.url ? (
                <img
                  src={draft.backdrop.file.url}
                  alt="무대 배경 미리보기"
                  className="w-full max-h-40 object-cover rounded-lg border border-line"
                />
              ) : (
                <div className="text-muted">감지된 배경 이미지가 없습니다.</div>
              )}
            </div>
          )}

          {kind === 'other' && (
            <div className="rounded-lg border border-line bg-cream/50 p-3 text-xs text-muted">
              첨부 미디어 파일 {draft.genericFiles.length}개와 본문/메타데이터를 영구 저장합니다.
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className={`px-4 py-2 rounded-lg text-xs font-semibold ${BUTTON_SECONDARY}`}
            >
              취소
            </button>
            <button
              type="submit"
              disabled={
                isSaving ||
                (kind === 'persona_profile' && personaSaveMode === 'merge' && !mergeTargetId) ||
                ((kind !== 'persona_profile' || personaSaveMode === 'create') && !name.trim())
              }
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 ${BUTTON_PRIMARY}`}
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <HardDriveDownload className="w-3.5 h-3.5" />
              )}
              {isSaving
                ? '영구 보관 중...'
                : kind === 'persona_profile' && personaSaveMode === 'merge'
                  ? '기존 페르소나에 병합'
                  : '영구 저장'}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
