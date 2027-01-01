import { useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Camera,
  Check,
  ExternalLink,
  FileArchive,
  FileText,
  HardDrive,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mic,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import {
  HOLOBOX_PERSONA_LABELS,
  type HoloboxPersonaId,
} from '../../domain/entities/artifact.ts';
import {
  ASSET_KIND_LABELS,
  BUILTIN_STUDIO_PROJECTS,
  summarizeAssetMirrorStatus,
  type AssetKind,
  type ContentAsset,
} from '../../domain/entities/asset.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { BackButton } from '../components/BackButton.tsx';
import { BottomSheet } from '../components/BottomSheet.tsx';
import { HoloboxLabBottomSheet } from '../components/HoloboxLabBottomSheet.tsx';
import { HoloboxStudioNav } from '../components/HoloboxStudioNav.tsx';
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from '../components/buttonStyles.ts';

type KindFilter = 'ALL' | AssetKind;

const KIND_TABS: Array<{ key: KindFilter; label: string }> = [
  { key: 'ALL', label: '전체' },
  { key: 'vrm', label: 'VRM' },
  { key: 'voice', label: '목소리' },
  { key: 'prompt', label: '프롬프트' },
  { key: 'persona_profile', label: '페르소나' },
  { key: 'shorts_rig', label: 'VRMA 리깅' },
  { key: 'backdrop', label: '배경' },
  { key: 'camera_direction', label: '카메라 연출' },
  { key: 'other', label: '기타' },
];

export function StudioProjectPage() {
  const { projectKey: rawProjectKey } = useParams<{ projectKey: string }>();
  const projectKey = decodeURIComponent(rawProjectKey || 'holobox').toLowerCase();
  const isHolobox = projectKey === 'holobox';

  const qc = useQueryClient();
  const { useCases } = useAppServices();

  const [kindFilter, setKindFilter] = useState<KindFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Live Holobox composition state
  const [selectedPersonaId, setSelectedPersonaId] = useState<string | null>(null);
  const [builtinPersona, setBuiltinPersona] = useState<HoloboxPersonaId>('vivi');
  const [selectedRigId, setSelectedRigId] = useState<string | null>(null);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [labOpen, setLabOpen] = useState(false);

  // Inline audio preview state for persona voice / rig audio
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingAssetId, setPlayingAssetId] = useState<string | null>(null);

  // Edit modal state
  const [editingAsset, setEditingAsset] = useState<ContentAsset | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editPromptContent, setEditPromptContent] = useState('');

  // Quick prompt create sheet
  const [newPromptOpen, setNewPromptOpen] = useState(false);
  const [newPromptName, setNewPromptName] = useState('');
  const [newPromptPersonaId, setNewPromptPersonaId] = useState('');
  const [newPromptContent, setNewPromptContent] = useState('');

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ['assets', projectKey],
    queryFn: () => useCases.assets.listAssets({ projectKey }),
    staleTime: 5000,
  });

  const builtinProject = useMemo(
    () => BUILTIN_STUDIO_PROJECTS.find((b) => b.key === projectKey) ?? null,
    [projectKey],
  );
  const projectDisplayName = builtinProject?.name ?? projectKey;
  const projectIconSrc = builtinProject?.iconPath
    ? `${import.meta.env.BASE_URL}${builtinProject.iconPath}`
    : null;

  const personas = useMemo(
    () => assets.filter((a) => a.kind === 'persona_profile'),
    [assets],
  );
  const rigs = useMemo(() => assets.filter((a) => a.kind === 'shorts_rig'), [assets]);
  const cameras = useMemo(
    () => assets.filter((a) => a.kind === 'camera_direction'),
    [assets],
  );
  const others = useMemo(() => assets.filter((a) => a.kind === 'other'), [assets]);

  const selectedPersona = useMemo(
    () => personas.find((p) => p.id === selectedPersonaId) ?? null,
    [personas, selectedPersonaId],
  );
  const selectedRig = useMemo(
    () => rigs.find((r) => r.id === selectedRigId) ?? null,
    [rigs, selectedRigId],
  );
  const selectedCamera = useMemo(
    () => cameras.find((c) => c.id === selectedCameraId) ?? null,
    [cameras, selectedCameraId],
  );

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((asset) => {
      if (kindFilter !== 'ALL' && asset.kind !== kindFilter) return false;
      if (!q) return true;
      const haystack = [asset.name, asset.description, ...asset.tags].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [assets, kindFilter, searchQuery]);

  const countForTab = (key: KindFilter): number => {
    if (key === 'ALL') return assets.length;
    return assets.filter((a) => a.kind === key).length;
  };

  const createPromptMut = useMutation({
    mutationFn: () =>
      useCases.assets.createAsset({
        project_key: projectKey,
        kind: 'prompt',
        name: newPromptName.trim(),
        tags: ['프롬프트', ...(newPromptPersonaId.trim() ? [newPromptPersonaId.trim()] : [])],
        prompt: {
          content: newPromptContent.trim(),
          persona_id: newPromptPersonaId.trim() || null,
          persona_name: newPromptName.trim(),
          base_theme: 'vivi',
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assets'] });
      setNewPromptOpen(false);
      setNewPromptName('');
      setNewPromptPersonaId('');
      setNewPromptContent('');
    },
  });

  const deleteMut = useMutation({
    mutationFn: (asset: ContentAsset) => useCases.assets.deleteAsset(asset.id, asset.name),
    onSuccess: (_res, asset) => {
      if (selectedPersonaId === asset.id) setSelectedPersonaId(null);
      if (selectedRigId === asset.id) setSelectedRigId(null);
      if (selectedCameraId === asset.id) setSelectedCameraId(null);
      qc.invalidateQueries({ queryKey: ['assets'] });
    },
  });

  const updateMut = useMutation({
    mutationFn: (params: {
      id: string;
      name: string;
      description: string;
      tags: string[];
      promptContent?: string;
    }) =>
      useCases.assets.updateAsset(params.id, {
        name: params.name,
        description: params.description,
        tags: params.tags,
        ...(params.promptContent !== undefined ? { prompt_content: params.promptContent } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assets'] });
      setEditingAsset(null);
    },
  });

  const openEdit = (asset: ContentAsset) => {
    setEditingAsset(asset);
    setEditName(asset.name);
    setEditDesc(asset.description);
    setEditTags(asset.tags.join(', '));
    setEditPromptContent(asset.data.prompt?.content ?? '');
  };

  const toggleAudioPreview = (assetId: string, audioUrl: string) => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (playingAssetId === assetId) {
      el.pause();
      setPlayingAssetId(null);
      return;
    }
    el.src = audioUrl;
    el.currentTime = 0;
    void el.play().then(
      () => setPlayingAssetId(assetId),
      () => setPlayingAssetId(null),
    );
  };

  const isSelectedForLab = (asset: ContentAsset): boolean => {
    if (asset.kind === 'persona_profile') return selectedPersonaId === asset.id;
    if (asset.kind === 'shorts_rig') return selectedRigId === asset.id;
    if (asset.kind === 'camera_direction') return selectedCameraId === asset.id;
    return false;
  };

  const toggleSelectForLab = (asset: ContentAsset) => {
    if (asset.kind === 'persona_profile') {
      setSelectedPersonaId((prev) => (prev === asset.id ? null : asset.id));
    } else if (asset.kind === 'shorts_rig') {
      setSelectedRigId((prev) => (prev === asset.id ? null : asset.id));
    } else if (asset.kind === 'camera_direction') {
      setSelectedCameraId((prev) => (prev === asset.id ? null : asset.id));
    }
  };

  const openLabWithAsset = (asset: ContentAsset) => {
    if (asset.kind === 'persona_profile') setSelectedPersonaId(asset.id);
    else if (asset.kind === 'shorts_rig') setSelectedRigId(asset.id);
    else if (asset.kind === 'camera_direction') setSelectedCameraId(asset.id);
    setLabOpen(true);
  };

  const resetCombination = () => {
    setSelectedPersonaId(null);
    setSelectedRigId(null);
    setSelectedCameraId(null);
    setBuiltinPersona('vivi');
  };

  const hasAnySelection = Boolean(selectedPersonaId || selectedRigId || selectedCameraId);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <audio
        ref={previewAudioRef}
        onEnded={() => setPlayingAssetId(null)}
        onPause={() => setPlayingAssetId(null)}
        className="hidden"
      />

      {/* Top Depth Bar / Holobox Group Submenu */}
      {isHolobox ? (
        <HoloboxStudioNav assetCount={assets.length} />
      ) : (
        <div className="flex items-center justify-between gap-2">
          <BackButton to="/studio" label="스튜디오" />
          <div className="flex items-center gap-2 text-xs text-paper/70">
            {projectIconSrc && (
              <img
                src={projectIconSrc}
                alt={projectDisplayName}
                className="w-5 h-5 rounded-md object-cover ring-1 ring-white/15"
              />
            )}
            <span className="font-bold text-paper">{projectDisplayName}</span>
            <span className="text-paper/45">{assets.length}건</span>
          </div>
        </div>
      )}

      {/* Holobox Live Combination Composer Bar */}
      {isHolobox && (
        <section className="rounded-2xl border border-gold/35 bg-gradient-to-br from-[#0d1c2e] via-[#0a1424] to-[#060b13] p-4 space-y-3.5 shadow-lg shadow-black/30">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-bold text-gold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              실시간 무대 조합
            </div>
            {hasAnySelection && (
              <button
                type="button"
                onClick={resetCombination}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-paper/60 hover:text-paper transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                선택 초기화
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Slot 1: Persona */}
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/50">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3 h-3 text-gold" />
                  페르소나
                </span>
                {selectedPersona && (
                  <button
                    type="button"
                    onClick={() => setSelectedPersonaId(null)}
                    className="text-paper/45 hover:text-paper"
                  >
                    해제
                  </button>
                )}
              </div>
              {selectedPersona ? (
                <div className="flex items-center gap-2">
                  {selectedPersona.thumbnail_url ? (
                    <img
                      src={selectedPersona.thumbnail_url}
                      alt={selectedPersona.name}
                      className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-gold/15 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-gold" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-paper truncate">
                      {selectedPersona.name}
                    </div>
                    <div className="text-[10px] text-paper/55">
                      {[
                        selectedPersona.data.persona?.vrm ? 'VRM' : null,
                        selectedPersona.data.persona?.voice ? '음성' : null,
                        selectedPersona.data.persona?.illustration ? '일러스트' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '프로필'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1 flex-wrap pt-0.5">
                  {(['vivi', 'ttori', 'bongpro'] as HoloboxPersonaId[]).map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setBuiltinPersona(pid)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                        builtinPersona === pid
                          ? 'bg-gold text-ink'
                          : 'bg-white/5 text-paper/65 hover:bg-white/10'
                      }`}
                    >
                      {HOLOBOX_PERSONA_LABELS[pid]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Slot 2: Shorts Rig */}
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/50">
                <span className="inline-flex items-center gap-1">
                  <Music className="w-3 h-3 text-teal-line" />
                  쇼츠 리깅
                </span>
                {selectedRig && (
                  <button
                    type="button"
                    onClick={() => setSelectedRigId(null)}
                    className="text-paper/45 hover:text-paper"
                  >
                    해제
                  </button>
                )}
              </div>
              {selectedRig ? (
                <div className="flex items-center gap-2">
                  {selectedRig.thumbnail_url ? (
                    <img
                      src={selectedRig.thumbnail_url}
                      alt={selectedRig.name}
                      className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-teal/20 flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4 text-teal-line" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-paper truncate">{selectedRig.name}</div>
                    <div className="text-[10px] text-paper/55">
                      {[
                        selectedRig.data.rig?.vrma ? 'VRMA' : null,
                        selectedRig.data.rig?.audio ? '오디오' : null,
                        selectedRig.data.rig?.estimated_bpm
                          ? `${Math.round(selectedRig.data.rig.estimated_bpm)} BPM`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '모션'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-paper/45 pt-1">선택 안 함 (기본 모션)</div>
              )}
            </div>

            {/* Slot 3: Camera & Stage */}
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/50">
                <span className="inline-flex items-center gap-1">
                  <Camera className="w-3 h-3 text-olive-line" />
                  카메라·무대 연출
                </span>
                {selectedCamera && (
                  <button
                    type="button"
                    onClick={() => setSelectedCameraId(null)}
                    className="text-paper/45 hover:text-paper"
                  >
                    해제
                  </button>
                )}
              </div>
              {selectedCamera ? (
                <div className="flex items-center gap-2">
                  {selectedCamera.thumbnail_url ? (
                    <img
                      src={selectedCamera.thumbnail_url}
                      alt={selectedCamera.name}
                      className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-olive/20 flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4 text-olive-line" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-paper truncate">
                      {selectedCamera.name}
                    </div>
                    <div className="text-[10px] text-paper/55">
                      {[
                        selectedCamera.data.camera?.cue_count
                          ? `${selectedCamera.data.camera.cue_count}컷`
                          : null,
                        selectedCamera.data.camera?.stage_spec ? '조명·FX' : null,
                        selectedCamera.data.camera?.backdrop ? '백드롭' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '연출'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-paper/45 pt-1">선택 안 함 (기본 무대)</div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setLabOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gold hover:bg-gold-line-strong text-paper text-sm font-bold shadow-[0_0_18px_rgba(0,229,255,0.35)] transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Holobox 무대 열기 (실시간 조합 실험)
            </button>
          </div>
        </section>
      )}

      {/* Filter Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          {KIND_TABS.map((tab) => {
            const active = kindFilter === tab.key;
            const cnt = countForTab(tab.key);
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setKindFilter(tab.key)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-paper text-ink'
                    : 'bg-white/[0.06] text-paper/70 hover:bg-white/[0.12]'
                }`}
              >
                {tab.label} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {isHolobox && (
            <button
              type="button"
              onClick={() => setNewPromptOpen(true)}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gold/40 bg-gold/15 hover:bg-gold/25 text-xs font-semibold text-gold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              프롬프트 추가
            </button>
          )}
          <div className="relative flex-1 sm:w-52 sm:flex-none">
            <Search className="w-3.5 h-3.5 text-paper/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="이름·태그 검색..."
              className="w-full rounded-lg border border-white/15 bg-white/[0.05] pl-8 pr-3 py-1.5 text-xs text-paper placeholder:text-paper/40 focus:border-gold focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Asset Vault List */}
      {isLoading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-paper/55">
          <Loader2 className="w-4 h-4 animate-spin text-gold" />
          영구 저장된 에셋을 불러오는 중...
        </div>
      ) : filteredAssets.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center space-y-2.5">
          <FileArchive className="w-7 h-7 text-paper/35 mx-auto" />
          <div className="text-sm font-semibold text-paper">
            {assets.length === 0
              ? '아직 영구 저장된 에셋이 없습니다.'
              : '조건에 맞는 에셋이 없습니다.'}
          </div>
          <p className="text-xs text-paper/55 max-w-sm mx-auto leading-relaxed">
            피드 상세 화면에서 <strong className="text-paper/85">에셋 저장</strong>을 눌러 보관할 수 있습니다.
          </p>
          <Link
            to="/saved"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gold/40 bg-gold/15 hover:bg-gold/25 text-xs font-semibold text-gold transition-colors"
          >
            저장함에서 컨텐츠 선택하기
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredAssets.map((asset) => {
            const selected = isSelectedForLab(asset);
            const mirror = summarizeAssetMirrorStatus(asset);
            const pd = asset.data.persona;
            const vd = asset.data.vrm;
            const vod = asset.data.voice;
            const prd = asset.data.prompt;
            const rd = asset.data.rig;
            const bd = asset.data.backdrop;
            const cd = asset.data.camera;
            const playableAudioUrl = pd?.voice?.url ?? vod?.file?.url ?? rd?.audio?.url ?? null;
            const isPlayingThis = playingAssetId === asset.id;
            const canSelectForLab =
              asset.kind === 'persona_profile' ||
              asset.kind === 'shorts_rig' ||
              asset.kind === 'camera_direction';

            return (
              <div
                key={asset.id}
                className={`rounded-xl border transition-colors overflow-hidden flex flex-col ${
                  selected
                    ? 'border-gold bg-[#0c1a2a]'
                    : 'border-white/12 bg-white/[0.04] hover:border-white/25'
                }`}
              >
                <div className="p-3.5 flex gap-3 flex-1">
                  {/* Thumbnail */}
                  {asset.thumbnail_url ? (
                    <img
                      src={asset.thumbnail_url}
                      alt={asset.name}
                      className="w-20 h-20 rounded-lg object-cover border border-white/15 bg-black/40 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-lg border border-white/10 bg-black/35 flex items-center justify-center shrink-0">
                      {asset.kind === 'persona_profile' ? (
                        <User className="w-6 h-6 text-gold/70" />
                      ) : asset.kind === 'vrm' ? (
                        <Box className="w-6 h-6 text-gold/70" />
                      ) : asset.kind === 'voice' ? (
                        <Mic className="w-6 h-6 text-teal-line/80" />
                      ) : asset.kind === 'prompt' ? (
                        <FileText className="w-6 h-6 text-olive-line/80" />
                      ) : asset.kind === 'backdrop' ? (
                        <ImageIcon className="w-6 h-6 text-olive-line/80" />
                      ) : asset.kind === 'shorts_rig' ? (
                        <Music className="w-6 h-6 text-teal-line/70" />
                      ) : asset.kind === 'camera_direction' ? (
                        <Camera className="w-6 h-6 text-olive-line/70" />
                      ) : (
                        <FileArchive className="w-6 h-6 text-paper/45" />
                      )}
                    </div>
                  )}

                  {/* Body */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-gold/15 border border-gold/30 text-[10px] font-bold text-gold">
                        {ASSET_KIND_LABELS[asset.kind].shortLabel}
                      </span>
                      {mirror.totalFiles > 0 && (
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            mirror.fallbackFiles === 0
                              ? 'bg-olive/25 text-olive'
                              : 'bg-white/10 text-paper/65'
                          }`}
                          title={
                            mirror.fallbackFiles === 0
                              ? '모든 파일이 백엔드 영구 볼륨에 보관됨'
                              : `영구 보관 ${mirror.mirroredFiles}개, 원본 URL 폴백 ${mirror.fallbackFiles}개`
                          }
                        >
                          {mirror.fallbackFiles === 0 ? (
                            <HardDrive className="w-2.5 h-2.5" />
                          ) : (
                            <Link2 className="w-2.5 h-2.5" />
                          )}
                          {mirror.fallbackFiles === 0
                            ? `영구보관 ${mirror.mirroredFiles}`
                            : `보관 ${mirror.mirroredFiles} · 폴백 ${mirror.fallbackFiles}`}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-paper leading-snug line-clamp-1">
                      {asset.name}
                    </h3>

                    {asset.description && (
                      <p className="text-xs text-paper/60 line-clamp-1">{asset.description}</p>
                    )}

                    {/* Kind-specific badges */}
                    {asset.kind === 'persona_profile' && pd && (
                      <div className="flex items-center gap-1 flex-wrap pt-0.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            pd.vrm ? 'bg-gold/25 text-gold' : 'bg-white/5 text-paper/30'
                          }`}
                        >
                          VRM
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            pd.voice ? 'bg-teal/30 text-teal' : 'bg-white/5 text-paper/30'
                          }`}
                        >
                          음성
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            pd.illustration
                              ? 'bg-olive/30 text-olive'
                              : 'bg-white/5 text-paper/30'
                          }`}
                        >
                          일러스트{pd.illustrations && pd.illustrations.length > 1 ? ` (${pd.illustrations.length})` : ''}
                        </span>
                      </div>
                    )}

                    {asset.kind === 'vrm' && vd && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px] text-paper/70">
                        <span className="px-1.5 py-0.5 rounded bg-gold/25 text-gold font-semibold">
                          VRM
                        </span>
                        {vd.expressions_count != null && <span>표정 {vd.expressions_count}종</span>}
                        {vd.spring_bones_count != null && <span>물리 {vd.spring_bones_count}</span>}
                      </div>
                    )}

                    {asset.kind === 'voice' && vod && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px] text-paper/70">
                        <span className="px-1.5 py-0.5 rounded bg-teal/30 text-teal font-semibold">
                          음성
                        </span>
                        {vod.voice_meta?.voice && <span>{vod.voice_meta.voice}</span>}
                        {vod.voice_meta?.tts_engine && <span>{vod.voice_meta.tts_engine}</span>}
                      </div>
                    )}

                    {asset.kind === 'prompt' && prd && (
                      <p className="text-[11px] text-paper/60 line-clamp-2 pt-0.5">
                        {prd.content}
                      </p>
                    )}

                    {asset.kind === 'backdrop' && bd && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px] text-paper/70">
                        <span className="px-1.5 py-0.5 rounded bg-olive/30 text-olive font-semibold">
                          무대 배경
                        </span>
                        {bd.base_theme && (
                          <span>테마 {HOLOBOX_PERSONA_LABELS[bd.base_theme]}</span>
                        )}
                      </div>
                    )}

                    {asset.kind === 'shorts_rig' && rd && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px] text-paper/70">
                        {rd.vrma && (
                          <span className="px-1.5 py-0.5 rounded bg-gold/20 text-gold font-semibold">
                            VRMA
                          </span>
                        )}
                        {rd.audio && (
                          <span className="px-1.5 py-0.5 rounded bg-teal/25 text-teal font-semibold">
                            오디오
                          </span>
                        )}
                        {rd.estimated_bpm && <span>{Math.round(rd.estimated_bpm)} BPM</span>}
                        {rd.duration_sec ? <span>{rd.duration_sec.toFixed(1)}초</span> : null}
                      </div>
                    )}

                    {asset.kind === 'camera_direction' && cd && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px] text-paper/70">
                        {cd.cue_count ? (
                          <span className="px-1.5 py-0.5 rounded bg-gold/20 text-gold font-semibold">
                            카메라 {cd.cue_count}컷
                          </span>
                        ) : null}
                        {cd.stage_spec && (
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-paper/80 font-semibold">
                            무대 조명·FX
                          </span>
                        )}
                        {cd.backdrop && (
                          <span className="px-1.5 py-0.5 rounded bg-olive/25 text-olive font-semibold">
                            백드롭
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="px-3.5 py-2 border-t border-white/10 bg-black/25 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {isHolobox && canSelectForLab && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleSelectForLab(asset)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            selected
                              ? 'bg-gold text-ink'
                              : 'bg-white/10 text-paper hover:bg-white/15'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                          {selected ? '조합 선택됨' : '조합에 선택'}
                        </button>

                        <button
                          type="button"
                          onClick={() => openLabWithAsset(asset)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-gold/40 bg-gold/10 hover:bg-gold/20 text-[11px] font-semibold text-gold transition-colors"
                          title="선택 후 바로 Holobox 무대 열기"
                        >
                          <Play className="w-3 h-3" />
                          무대
                        </button>
                      </>
                    )}

                    {playableAudioUrl && (
                      <button
                        type="button"
                        onClick={() => toggleAudioPreview(asset.id, playableAudioUrl)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          isPlayingThis
                            ? 'border-teal-line bg-teal/35 text-teal'
                            : 'border-white/15 bg-white/5 text-paper/80 hover:bg-white/10'
                        }`}
                        title="오디오 미리듣기"
                      >
                        {isPlayingThis ? <Pause className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                        {isPlayingThis ? '정지' : '듣기'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {asset.source_job_ids[0] && (
                      <Link
                        to={`/jobs/${asset.source_job_ids[0]}`}
                        className="p-1.5 rounded-md text-paper/50 hover:text-paper hover:bg-white/10 transition-colors"
                        title="원본 피드 보기"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(asset)}
                      className="p-1.5 rounded-md text-paper/50 hover:text-paper hover:bg-white/10 transition-colors"
                      title="이름·태그 수정"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deleteMut.isPending}
                      onClick={() => {
                        if (window.confirm(`'${asset.name}' 에셋과 보관된 파일을 영구 삭제할까요?`)) {
                          deleteMut.mutate(asset);
                        }
                      }}
                      className="p-1.5 rounded-md text-paper/50 hover:text-clay-line hover:bg-clay/20 transition-colors"
                      title="영구 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Wide Holobox Live Lab BottomSheet */}
      {isHolobox && (
        <HoloboxLabBottomSheet
          open={labOpen}
          onClose={() => setLabOpen(false)}
          personas={personas}
          rigs={rigs}
          cameras={cameras}
          selectedPersonaId={selectedPersonaId}
          builtinPersona={builtinPersona}
          selectedRigId={selectedRigId}
          selectedCameraId={selectedCameraId}
          onSelectPersona={setSelectedPersonaId}
          onSelectBuiltinPersona={setBuiltinPersona}
          onSelectRig={setSelectedRigId}
          onSelectCamera={setSelectedCameraId}
          onResetAll={resetCombination}
        />
      )}

      {/* Quick Create Prompt Asset BottomSheet */}
      <BottomSheet
        open={newPromptOpen}
        onClose={() => setNewPromptOpen(false)}
        title="새 페르소나 프롬프트 저장"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createPromptMut.mutate();
          }}
          className="space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-paper mb-1">
                프롬프트 이름 *
              </label>
              <input
                type="text"
                required
                value={newPromptName}
                onChange={(e) => setNewPromptName(e.target.value)}
                placeholder="예: 하늘 심야 라디오 프롬프트"
                className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-paper mb-1">
                페르소나 ID 힌트 (선택)
              </label>
              <input
                type="text"
                value={newPromptPersonaId}
                onChange={(e) => setNewPromptPersonaId(e.target.value)}
                placeholder="예: haneul"
                className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper font-mono focus:border-gold focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-paper mb-1">
              프롬프트 본문 *
            </label>
            <textarea
              rows={8}
              required
              value={newPromptContent}
              onChange={(e) => setNewPromptContent(e.target.value)}
              placeholder="캐릭터 성격, 말투, 방송 진행 스타일, 시스템 프롬프트를 입력하세요."
              className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper font-mono focus:border-gold focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewPromptOpen(false)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold ${BUTTON_SECONDARY}`}
            >
              취소
            </button>
            <button
              type="submit"
              disabled={
                createPromptMut.isPending || !newPromptName.trim() || !newPromptContent.trim()
              }
              className={`px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 ${BUTTON_PRIMARY}`}
            >
              {createPromptMut.isPending ? '저장 중...' : '프롬프트 저장'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Edit Asset Metadata BottomSheet */}
      <BottomSheet
        open={Boolean(editingAsset)}
        onClose={() => setEditingAsset(null)}
        title="에셋 정보 수정"
      >
        {editingAsset && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMut.mutate({
                id: editingAsset.id,
                name: editName.trim(),
                description: editDesc.trim(),
                tags: editTags
                  .split(/[,，]/)
                  .map((t) => t.trim().replace(/^#+/, ''))
                  .filter(Boolean),
                ...(editingAsset.kind === 'prompt'
                  ? { promptContent: editPromptContent }
                  : {}),
              });
            }}
            className="space-y-3.5"
          >
            <div>
              <label className="block text-xs font-semibold text-paper mb-1">이름</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-paper mb-1">설명</label>
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-paper mb-1">
                태그 (쉼표 구분)
              </label>
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
              />
            </div>
            {editingAsset.kind === 'prompt' && (
              <div>
                <label className="block text-xs font-semibold text-paper mb-1">
                  프롬프트 본문
                </label>
                <textarea
                  rows={7}
                  value={editPromptContent}
                  onChange={(e) => setEditPromptContent(e.target.value)}
                  className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper font-mono focus:border-gold focus:outline-none"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold ${BUTTON_SECONDARY}`}
              >
                취소
              </button>
              <button
                type="submit"
                disabled={updateMut.isPending || !editName.trim()}
                className={`px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 ${BUTTON_PRIMARY}`}
              >
                {updateMut.isPending ? '저장 중...' : '저장'}
              </button>
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
