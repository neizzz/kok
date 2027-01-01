import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Music,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import {
  HOLOBOX_PERSONA_LABELS,
  type HoloboxEmbedConfig,
  type HoloboxPersonaId,
} from '../../domain/entities/artifact.ts';
import { listSelectableBackdropAssets } from '../../domain/entities/asset.ts';
import {
  HOLOBOX_TRIGGER_LABELS,
  type ApplyHoloboxReactionResponse,
  type HoloboxReactionTriggerType,
} from '../../domain/entities/holobox.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { HoloboxStageEmbed } from '../components/HoloboxStageEmbed.tsx';
import { HoloboxStudioNav } from '../components/HoloboxStudioNav.tsx';

const TRIGGER_TYPES: HoloboxReactionTriggerType[] = [
  'manual',
  'superchat',
  'keyword',
  'dance',
  'idle',
];

const STAGE_THEMES: Array<{ id: '' | HoloboxPersonaId; label: string }> = [
  { id: '', label: '에셋/페르소나 기본 테마' },
  { id: 'vivi', label: '비비 (하늘)' },
  { id: 'ttori', label: '또리 (노을)' },
  { id: 'bongpro', label: '봉프로 (밤바다)' },
];

export function HoloboxReactionCreatePage() {
  const qc = useQueryClient();
  const { useCases } = useAppServices();

  const { data: assets = [], isLoading: isLoadingAssets } = useQuery({
    queryKey: ['assets', 'holobox'],
    queryFn: () => useCases.assets.listAssets({ projectKey: 'holobox' }),
    staleTime: 5000,
  });

  const { data: personaList, isLoading: isLoadingPersonas } = useQuery({
    queryKey: ['holobox-personas'],
    queryFn: () => useCases.holobox.listPersonas(),
    staleTime: 10_000,
    meta: { silentError: true },
  });

  const personas = personaList?.personas ?? [];

  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('vivi');
  const [reactionName, setReactionName] = useState('');
  const [reactionId, setReactionId] = useState('');
  const [triggerType, setTriggerType] = useState<HoloboxReactionTriggerType>('manual');
  const [keywordsText, setKeywordsText] = useState('');
  const [minSuperchatKrw, setMinSuperchatKrw] = useState('10000');

  const [selectedVrmaAssetId, setSelectedVrmaAssetId] = useState<string | null>(null);
  const [includeRigAudio, setIncludeRigAudio] = useState(true);
  const [selectedBackdropAssetId, setSelectedBackdropAssetId] = useState<string | null>(null);
  const [selectedCameraAssetId, setSelectedCameraAssetId] = useState<string | null>(null);
  const [themeOverride, setThemeOverride] = useState<'' | HoloboxPersonaId>('');
  const [activateNow, setActivateNow] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  const [applyResult, setApplyResult] = useState<ApplyHoloboxReactionResponse | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  useEffect(() => {
    if (personas.length > 0 && !personas.some((p) => p.id === selectedPersonaId)) {
      setSelectedPersonaId(personas[0].id);
    }
  }, [personas, selectedPersonaId]);

  const { data: existingReactionsData } = useQuery({
    queryKey: ['holobox-reactions', selectedPersonaId],
    queryFn: () => useCases.holobox.listPersonaReactions(selectedPersonaId),
    enabled: Boolean(selectedPersonaId),
    staleTime: 10_000,
    meta: { silentError: true },
  });

  const vrmaAssets = useMemo(
    () => assets.filter((a) => a.kind === 'shorts_rig' && Boolean(a.data.rig?.vrma?.url)),
    [assets],
  );
  const backdropOptions = useMemo(() => listSelectableBackdropAssets(assets), [assets]);
  const cameraAssets = useMemo(
    () => assets.filter((a) => a.kind === 'camera_direction'),
    [assets],
  );

  const selectedPersonaSummary = useMemo(
    () => personas.find((p) => p.id === selectedPersonaId) ?? null,
    [personas, selectedPersonaId],
  );
  const matchingLocalProfile = useMemo(
    () =>
      assets.find(
        (a) =>
          a.kind === 'persona_profile' &&
          (a.data.persona?.persona_id ?? '').trim().toLowerCase() ===
            selectedPersonaId.trim().toLowerCase(),
      ) ?? null,
    [assets, selectedPersonaId],
  );

  const selectedVrma = useMemo(
    () => vrmaAssets.find((a) => a.id === selectedVrmaAssetId) ?? null,
    [vrmaAssets, selectedVrmaAssetId],
  );
  const selectedBackdrop = useMemo(
    () => backdropOptions.find((b) => b.asset.id === selectedBackdropAssetId) ?? null,
    [backdropOptions, selectedBackdropAssetId],
  );
  const selectedCamera = useMemo(
    () => cameraAssets.find((c) => c.id === selectedCameraAssetId) ?? null,
    [cameraAssets, selectedCameraAssetId],
  );

  const applyMut = useMutation({
    mutationFn: () =>
      useCases.holobox.applyReaction({
        persona_id: selectedPersonaId,
        reaction_id: reactionId.trim() || null,
        reaction_name: reactionName.trim(),
        trigger_type: triggerType,
        trigger_keywords:
          triggerType === 'keyword'
            ? keywordsText
                .split(/[,，]/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        min_superchat_krw:
          triggerType === 'superchat' && Number(minSuperchatKrw) > 0
            ? Math.round(Number(minSuperchatKrw))
            : null,
        vrma_asset_id: selectedVrmaAssetId,
        backdrop_asset_id: selectedBackdropAssetId,
        camera_asset_id: selectedCameraAssetId,
        base_theme: themeOverride || null,
        include_rig_audio: includeRigAudio,
        activate_now: activateNow,
      }),
    onSuccess: (res) => {
      setApplyResult(res);
      setApplyError(null);
      void qc.invalidateQueries({ queryKey: ['holobox-personas'] });
      void qc.invalidateQueries({ queryKey: ['holobox-reactions', selectedPersonaId] });
    },
    onError: (err) => {
      setApplyResult(null);
      setApplyError(err instanceof Error ? err.message : 'Holobox 리액션 반영에 실패했습니다.');
    },
  });

  const previewConfig = useMemo<HoloboxEmbedConfig>(() => {
    const validBuiltinPersona: HoloboxPersonaId =
      selectedPersonaId === 'ttori' ||
      selectedPersonaId === 'bongpro' ||
      selectedPersonaId === 'vivi'
        ? selectedPersonaId
        : (selectedPersonaSummary?.base_theme ?? 'vivi');

    const resolvedTheme: HoloboxPersonaId =
      themeOverride ||
      selectedCamera?.data.camera?.base_theme ||
      selectedBackdrop?.baseTheme ||
      validBuiltinPersona;

    const resolvedBackdropUrl =
      selectedBackdrop?.backdropUrl ?? selectedCamera?.data.camera?.backdrop?.url ?? undefined;
    const resolvedStageSpec =
      selectedCamera?.data.camera?.stage_spec ?? selectedBackdrop?.stageSpec ?? undefined;

    return {
      vrmUrl: matchingLocalProfile?.data.persona?.vrm?.url ?? undefined,
      customAvatarName: selectedPersonaSummary?.name || selectedPersonaId,
      vrmaUrl: selectedVrma?.data.rig?.vrma?.url ?? undefined,
      audioUrl:
        includeRigAudio && selectedVrma?.data.rig?.audio?.url
          ? selectedVrma.data.rig.audio.url
          : undefined,
      backdropUrl: resolvedBackdropUrl,
      cameraTimeline: selectedCamera?.data.camera?.camera_timeline ?? undefined,
      stageProduction: resolvedStageSpec,
      persona: validBuiltinPersona,
      theme: resolvedTheme,
      personas: [validBuiltinPersona],
      overlay: false,
      fit: 'fill',
      align: 'auto',
      previewNote: `${selectedPersonaSummary?.name || selectedPersonaId} 리액션 미리보기`,
      sampleChat: [],
    };
  }, [
    selectedPersonaId,
    selectedPersonaSummary,
    matchingLocalProfile,
    selectedVrma,
    includeRigAudio,
    selectedBackdrop,
    selectedCamera,
    themeOverride,
  ]);

  const hasAnyCombo = Boolean(
    selectedVrmaAssetId || selectedBackdropAssetId || selectedCameraAssetId,
  );
  const canSubmit = Boolean(selectedPersonaId && reactionName.trim() && hasAnyCombo);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <HoloboxStudioNav assetCount={assets.length} />

      <div className="rounded-2xl border border-teal-line/35 bg-gradient-to-br from-[#132022] via-[#171812] to-[#14110c] p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1">
            <h1 className="text-base sm:text-lg font-bold text-paper flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-teal-line" />
              리액션 생성
            </h1>
            <p className="text-xs text-paper/65">
              대상 <strong className="text-paper/90">페르소나</strong>를 고른 뒤{' '}
              <strong className="text-paper/90">VRMA · 배경 · 카메라 연출</strong>을 조합해 해당
              페르소나에 즉시 반영합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-paper transition-colors"
          >
            {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showPreview ? '무대 프리뷰 숨기기' : '무대 프리뷰 보기'}
          </button>
        </div>
      </div>

      {showPreview && <HoloboxStageEmbed config={previewConfig} variant="detail" />}

      {isLoadingAssets || isLoadingPersonas ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-paper/55">
          <Loader2 className="w-4 h-4 animate-spin text-gold" />
          페르소나와 에셋을 불러오는 중...
        </div>
      ) : (
        <div className="space-y-4">
          {/* Step 1: Select Target Persona */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-gold" />
                <h2 className="text-sm font-bold text-paper">1. 대상 페르소나 선택</h2>
                <span className="text-[11px] text-paper/50">({personas.length}명)</span>
              </div>
              <Link
                to="/studio/holobox/persona"
                className="text-[11px] font-semibold text-gold hover:underline"
              >
                + 새 페르소나 생성
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {personas.map((p) => {
                const active = selectedPersonaId === p.id;
                const sourceLabel =
                  p.source === 'holobox'
                    ? 'Holobox'
                    : p.source === 'builtin'
                      ? '기본'
                      : 'Kok 로컬';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPersonaId(p.id)}
                    className={`text-left rounded-xl border p-3 space-y-1.5 transition-colors ${
                      active
                        ? 'border-gold bg-gold/15'
                        : 'border-white/10 bg-black/25 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-paper truncate">{p.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-paper/75 shrink-0">
                        {sourceLabel}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-paper/50">
                      {p.id} · 테마 {HOLOBOX_PERSONA_LABELS[p.base_theme]}
                    </div>
                    <div className="flex items-center gap-1 flex-wrap text-[10px]">
                      {p.has_vrm && (
                        <span className="px-1.5 py-0.5 rounded bg-gold/20 text-gold">VRM</span>
                      )}
                      {p.has_voice && (
                        <span className="px-1.5 py-0.5 rounded bg-teal/25 text-teal">
                          음성
                        </span>
                      )}
                      {p.reactions_count > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-olive/25 text-olive">
                          리액션 {p.reactions_count}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {existingReactionsData && existingReactionsData.reactions.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] font-semibold text-paper/60">
                  이 페르소나에 등록된 리액션 ({existingReactionsData.reactions.length}) — 클릭해 덮어쓰기
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {existingReactionsData.reactions.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setReactionId(r.id);
                        setReactionName(r.name);
                        setTriggerType(r.trigger_type);
                        setKeywordsText(r.trigger_keywords.join(', '));
                        if (r.min_superchat_krw) setMinSuperchatKrw(String(r.min_superchat_krw));
                      }}
                      className="px-2.5 py-1 rounded-lg border border-white/12 bg-black/30 hover:border-gold text-[11px] text-paper/80"
                    >
                      {r.name} ({HOLOBOX_TRIGGER_LABELS[r.trigger_type].label})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Step 2: Reaction Metadata & Trigger */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <h2 className="text-sm font-bold text-paper">2. 리액션 정보 및 트리거</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-paper/70 mb-1">
                  리액션 이름 *
                </label>
                <input
                  type="text"
                  value={reactionName}
                  onChange={(e) => setReactionName(e.target.value)}
                  placeholder="예: 1만원 슈퍼챗 포인트 댄스"
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-paper placeholder:text-paper/35 focus:border-gold focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-paper/70 mb-1">
                  리액션 ID (선택, 비우면 자동 생성)
                </label>
                <input
                  type="text"
                  value={reactionId}
                  onChange={(e) => setReactionId(e.target.value)}
                  placeholder="예: superchat-dance-1"
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-paper font-mono placeholder:text-paper/35 focus:border-gold focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-paper/70">실행 트리거</div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {TRIGGER_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTriggerType(t)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      triggerType === t
                        ? 'bg-gold text-ink'
                        : 'bg-white/[0.06] text-paper/75 hover:bg-white/[0.12]'
                    }`}
                  >
                    {HOLOBOX_TRIGGER_LABELS[t].label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-paper/55">
                {HOLOBOX_TRIGGER_LABELS[triggerType].description}
              </p>
            </div>

            {triggerType === 'superchat' && (
              <div className="max-w-xs">
                <label className="block text-[11px] font-semibold text-paper/70 mb-1">
                  최소 슈퍼챗 금액 (KRW)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={minSuperchatKrw}
                  onChange={(e) => setMinSuperchatKrw(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-paper font-mono focus:border-gold focus:outline-none"
                />
              </div>
            )}

            {triggerType === 'keyword' && (
              <div>
                <label className="block text-[11px] font-semibold text-paper/70 mb-1">
                  채팅 감지 키워드 (쉼표 구분)
                </label>
                <input
                  type="text"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="춤춰줘, 챌린지, 댄스"
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-paper placeholder:text-paper/35 focus:border-gold focus:outline-none"
                />
              </div>
            )}
          </section>

          {/* Step 3: VRMA Motion Picker */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-teal-line" />
                <h2 className="text-sm font-bold text-paper">3. VRMA 모션 선택</h2>
                <span className="text-[11px] text-paper/50">({vrmaAssets.length}건)</span>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-paper/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeRigAudio}
                    onChange={(e) => setIncludeRigAudio(e.target.checked)}
                  />
                  리깅 오디오 포함
                </label>
                {selectedVrmaAssetId && (
                  <button
                    type="button"
                    onClick={() => setSelectedVrmaAssetId(null)}
                    className="text-[11px] text-paper/55 hover:text-paper"
                  >
                    선택 해제
                  </button>
                )}
              </div>
            </div>

            {vrmaAssets.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-black/25 p-4 text-xs text-paper/55">
                저장된 VRMA 리깅 에셋이 없습니다.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {vrmaAssets.map((item) => {
                  const active = selectedVrmaAssetId === item.id;
                  const rd = item.data.rig;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        const next = active ? null : item.id;
                        setSelectedVrmaAssetId(next);
                        if (next && !reactionName.trim()) {
                          setReactionName(item.name);
                        }
                      }}
                      className={`text-left rounded-xl border p-3 flex items-center gap-2.5 transition-colors ${
                        active
                          ? 'border-gold bg-gold/15'
                          : 'border-white/10 bg-black/25 hover:border-white/25'
                      }`}
                    >
                      {item.thumbnail_url ? (
                        <img
                          src={item.thumbnail_url}
                          alt={item.name}
                          className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-teal/20 text-teal flex items-center justify-center shrink-0">
                          <Music className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-paper truncate">{item.name}</div>
                        <div className="text-[10px] text-paper/55 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="text-gold font-semibold">VRMA</span>
                          {rd?.audio && <span className="text-teal">오디오</span>}
                          {rd?.estimated_bpm ? <span>{Math.round(rd.estimated_bpm)} BPM</span> : null}
                          {rd?.duration_sec ? <span>{rd.duration_sec.toFixed(1)}초</span> : null}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Step 4: Backdrop Picker */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-olive-line" />
                <h2 className="text-sm font-bold text-paper">4. 무대 배경 선택</h2>
                <span className="text-[11px] text-paper/50">({backdropOptions.length}건)</span>
              </div>
              {selectedBackdropAssetId && (
                <button
                  type="button"
                  onClick={() => setSelectedBackdropAssetId(null)}
                  className="text-[11px] text-paper/55 hover:text-paper"
                >
                  선택 해제
                </button>
              )}
            </div>

            {backdropOptions.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-black/25 p-4 text-xs text-paper/55">
                저장된 배경 에셋이 없습니다. (카메라 연출에 포함된 백드롭도 자동으로 후보에 표시됩니다)
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {backdropOptions.map((opt) => {
                  const active = selectedBackdropAssetId === opt.asset.id;
                  return (
                    <button
                      key={opt.asset.id}
                      type="button"
                      onClick={() =>
                        setSelectedBackdropAssetId(active ? null : opt.asset.id)
                      }
                      className={`text-left rounded-xl overflow-hidden border transition-colors ${
                        active
                          ? 'border-gold ring-2 ring-gold/30'
                          : 'border-white/12 hover:border-white/30'
                      }`}
                    >
                      <div className="relative aspect-video bg-black/50">
                        <img
                          src={opt.backdropUrl}
                          alt={opt.asset.name}
                          className="w-full h-full object-cover"
                        />
                        {active && (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-gold text-ink flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="px-2.5 py-2 bg-black/40">
                        <div className="text-[11px] font-bold text-paper truncate">
                          {opt.asset.name}
                        </div>
                        <div className="text-[10px] text-paper/50">
                          {opt.asset.kind === 'backdrop' ? '배경 에셋' : '무대연출 백드롭'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Step 5: Camera & Stage Direction Picker */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-gold" />
                <h2 className="text-sm font-bold text-paper">5. 카메라·무대 연출 선택</h2>
                <span className="text-[11px] text-paper/50">({cameraAssets.length}건)</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="무대 테마 오버라이드"
                  value={themeOverride}
                  onChange={(e) => setThemeOverride(e.target.value as '' | HoloboxPersonaId)}
                  className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-[11px] text-paper focus:border-gold focus:outline-none"
                >
                  {STAGE_THEMES.map((t) => (
                    <option key={t.id || 'default'} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {selectedCameraAssetId && (
                  <button
                    type="button"
                    onClick={() => setSelectedCameraAssetId(null)}
                    className="text-[11px] text-paper/55 hover:text-paper"
                  >
                    선택 해제
                  </button>
                )}
              </div>
            </div>

            {cameraAssets.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-black/25 p-4 text-xs text-paper/55">
                저장된 카메라·무대 연출 에셋이 없습니다.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {cameraAssets.map((item) => {
                  const active = selectedCameraAssetId === item.id;
                  const cd = item.data.camera;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedCameraAssetId(active ? null : item.id)}
                      className={`text-left rounded-xl border p-3 flex items-center gap-2.5 transition-colors ${
                        active
                          ? 'border-gold bg-gold/15'
                          : 'border-white/10 bg-black/25 hover:border-white/25'
                      }`}
                    >
                      {item.thumbnail_url ? (
                        <img
                          src={item.thumbnail_url}
                          alt={item.name}
                          className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-olive/20 text-olive flex items-center justify-center shrink-0">
                          <Camera className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-paper truncate">{item.name}</div>
                        <div className="text-[10px] text-paper/55 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          {cd?.cue_count ? <span className="text-gold">카메라 {cd.cue_count}컷</span> : null}
                          {cd?.stage_spec && <span>조명·FX</span>}
                          {cd?.backdrop && <span>백드롭</span>}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Submit Panel */}
          <section className="rounded-xl border border-teal-line/35 bg-[#151e1e] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs text-paper/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activateNow}
                  onChange={(e) => setActivateNow(e.target.checked)}
                />
                반영과 동시에 Holobox 무대(/stage)에서 즉시 실행 테스트
              </label>

              <div className="flex items-center gap-1.5 text-[11px] text-paper/65">
                <span className="text-gold font-semibold">
                  대상: {selectedPersonaSummary?.name || selectedPersonaId}
                </span>
                <span>·</span>
                <span className={selectedVrma ? 'text-teal font-semibold' : 'text-paper/35'}>
                  VRMA {selectedVrma ? '✓' : '·'}
                </span>
                <span className={selectedBackdrop ? 'text-olive font-semibold' : 'text-paper/35'}>
                  배경 {selectedBackdrop ? '✓' : '·'}
                </span>
                <span className={selectedCamera ? 'text-gold font-semibold' : 'text-paper/35'}>
                  카메라 {selectedCamera ? '✓' : '·'}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={!canSubmit || applyMut.isPending}
              onClick={() => applyMut.mutate()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gold hover:bg-gold-line-strong disabled:opacity-45 text-paper text-sm font-bold shadow-[0_0_18px_rgba(0,229,255,0.35)] transition-colors"
            >
              {applyMut.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {applyMut.isPending
                ? '페르소나에 리액션 반영 중...'
                : `'${selectedPersonaSummary?.name || selectedPersonaId}' 페르소나에 리액션 반영`}
            </button>

            {applyResult && (
              <div className="rounded-lg border border-olive-line/60 bg-olive/20 px-3.5 py-2.5 text-xs text-olive space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {applyResult.message}
                </div>
                <div className="text-[11px] font-mono text-paper/75">
                  persona={applyResult.persona_id} · reaction={applyResult.reaction_id}
                  {applyResult.activated ? ' · 즉시 활성화됨' : ''}
                </div>
                {applyResult.uploaded_files.length > 0 && (
                  <div className="text-[11px] text-paper/70">
                    전송된 파일: {applyResult.uploaded_files.join(', ')}
                  </div>
                )}
              </div>
            )}

            {applyError && (
              <div className="rounded-lg border border-clay-line/70 bg-clay/20 px-3.5 py-2.5 text-xs text-clay-line flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold break-words">{applyError}</div>
                  <div className="text-[11px] text-paper/65">
                    Holobox 서버에{' '}
                    <code className="font-mono">
                      PUT /api/studio/personas/:personaId/reactions/:reactionId
                    </code>{' '}
                    엔드포인트가 실행 중인지 확인하세요.
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
