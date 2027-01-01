import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Box,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  UserPlus,
} from 'lucide-react';
import {
  HOLOBOX_PERSONA_LABELS,
  type HoloboxEmbedConfig,
  type HoloboxPersonaId,
} from '../../domain/entities/artifact.ts';
import {
  listSelectablePromptAssets,
  listSelectableVoiceAssets,
  listSelectableVrmAssets,
} from '../../domain/entities/asset.ts';
import type { ApplyHoloboxPersonaResponse } from '../../domain/entities/holobox.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { HoloboxStageEmbed } from '../components/HoloboxStageEmbed.tsx';
import { HoloboxStudioNav } from '../components/HoloboxStudioNav.tsx';

const THEME_OPTIONS: Array<{ id: HoloboxPersonaId; label: string }> = [
  { id: 'vivi', label: '비비 (하늘)' },
  { id: 'ttori', label: '또리 (노을)' },
  { id: 'bongpro', label: '봉프로 (밤바다)' },
];

export function HoloboxPersonaCreatePage() {
  const qc = useQueryClient();
  const { useCases } = useAppServices();

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ['assets', 'holobox'],
    queryFn: () => useCases.assets.listAssets({ projectKey: 'holobox' }),
    staleTime: 5000,
  });

  const { data: personaList } = useQuery({
    queryKey: ['holobox-personas'],
    queryFn: () => useCases.holobox.listPersonas(),
    staleTime: 10_000,
    meta: { silentError: true },
  });

  const voiceOptions = useMemo(() => listSelectableVoiceAssets(assets), [assets]);
  const vrmOptions = useMemo(() => listSelectableVrmAssets(assets), [assets]);
  const promptOptions = useMemo(() => listSelectablePromptAssets(assets), [assets]);

  const [personaId, setPersonaId] = useState('');
  const [personaName, setPersonaName] = useState('');
  const [baseTheme, setBaseTheme] = useState<HoloboxPersonaId>('vivi');

  const [selectedVoiceAssetId, setSelectedVoiceAssetId] = useState<string | null>(null);
  const [selectedVrmAssetId, setSelectedVrmAssetId] = useState<string | null>(null);
  const [selectedPromptAssetId, setSelectedPromptAssetId] = useState<string | null>(null);
  const [promptText, setPromptText] = useState('');
  const [saveProfileAsset, setSaveProfileAsset] = useState(true);
  const [showPreview, setShowPreview] = useState(false);

  const [applyResult, setApplyResult] = useState<ApplyHoloboxPersonaResponse | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);

  const selectedVoice = useMemo(
    () => voiceOptions.find((v) => v.asset.id === selectedVoiceAssetId) ?? null,
    [voiceOptions, selectedVoiceAssetId],
  );
  const selectedVrm = useMemo(
    () => vrmOptions.find((v) => v.asset.id === selectedVrmAssetId) ?? null,
    [vrmOptions, selectedVrmAssetId],
  );

  const applyMut = useMutation({
    mutationFn: () =>
      useCases.holobox.applyPersona({
        persona_id: personaId.trim(),
        persona_name: personaName.trim(),
        base_theme: baseTheme,
        vrm_asset_id: selectedVrmAssetId,
        voice_asset_id: selectedVoiceAssetId,
        prompt_asset_id: selectedPromptAssetId,
        prompt_text: promptText.trim() || null,
        save_profile_asset: saveProfileAsset,
      }),
    onSuccess: (res) => {
      setApplyResult(res);
      setApplyError(null);
      void qc.invalidateQueries({ queryKey: ['assets'] });
      void qc.invalidateQueries({ queryKey: ['holobox-personas'] });
    },
    onError: (err) => {
      setApplyResult(null);
      setApplyError(err instanceof Error ? err.message : 'Holobox 프로필 적용에 실패했습니다.');
    },
  });

  const savePromptAssetMut = useMutation({
    mutationFn: () =>
      useCases.assets.createAsset({
        project_key: 'holobox',
        kind: 'prompt',
        name: personaName.trim() ? `${personaName.trim()} 프롬프트` : '새 페르소나 프롬프트',
        tags: ['Holobox', '프롬프트', ...(personaId.trim() ? [personaId.trim()] : [])],
        prompt: {
          content: promptText.trim(),
          persona_id: personaId.trim() || null,
          persona_name: personaName.trim() || null,
          base_theme: baseTheme,
        },
      }),
    onSuccess: (created) => {
      setSelectedPromptAssetId(created.id);
      void qc.invalidateQueries({ queryKey: ['assets'] });
    },
  });

  const toggleVoiceAudio = (assetId: string, url: string) => {
    const el = audioRef.current;
    if (!el) return;
    if (playingVoiceId === assetId) {
      el.pause();
      setPlayingVoiceId(null);
      return;
    }
    el.src = url;
    el.currentTime = 0;
    void el.play().then(
      () => setPlayingVoiceId(assetId),
      () => setPlayingVoiceId(null),
    );
  };

  const applyHintFromMeta = (meta: {
    personaId?: string | null;
    personaName?: string | null;
    baseTheme?: HoloboxPersonaId;
  }) => {
    if (!personaId && meta.personaId) setPersonaId(meta.personaId);
    if (!personaName && meta.personaName) setPersonaName(meta.personaName);
    if (meta.baseTheme) setBaseTheme(meta.baseTheme);
  };

  const previewConfig = useMemo<HoloboxEmbedConfig>(
    () => ({
      vrmUrl: selectedVrm?.vrmUrl,
      customAvatarName: personaName.trim() || selectedVrm?.asset.name || undefined,
      persona: baseTheme,
      theme: baseTheme,
      personas: [baseTheme],
      overlay: false,
      fit: 'fill',
      align: 'auto',
      previewNote: selectedVrm
        ? `VRM 프리뷰 · ${personaName.trim() || selectedVrm.asset.name}`
        : `기본 테마 · ${HOLOBOX_PERSONA_LABELS[baseTheme]}`,
      sampleChat: [],
    }),
    [selectedVrm, personaName, baseTheme],
  );

  const hasAnyMaterial = Boolean(
    selectedVoiceAssetId || selectedVrmAssetId || selectedPromptAssetId || promptText.trim(),
  );
  const canSubmit = Boolean(personaId.trim() && personaName.trim() && hasAnyMaterial);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <audio
        ref={audioRef}
        onEnded={() => setPlayingVoiceId(null)}
        onPause={() => setPlayingVoiceId(null)}
        className="hidden"
      />

      <HoloboxStudioNav assetCount={assets.length} />

      <div className="rounded-2xl border border-gold/30 bg-gradient-to-br from-[#0c1a2a] via-[#0a1322] to-[#05090f] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1">
            <h1 className="text-base sm:text-lg font-bold text-paper flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-gold" />
              페르소나 생성
            </h1>
            <p className="text-xs text-paper/65">
              저장된 <strong className="text-paper/90">목소리 · VRM · 프롬프트</strong>를 조합해 생성하면
              Holobox Studio API를 통해 프로필에 즉시 적용됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-paper transition-colors"
          >
            {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showPreview ? '3D 프리뷰 숨기기' : '3D 프리뷰 보기'}
          </button>
        </div>

        {/* Basic Profile Identity */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-paper/70 mb-1">
              페르소나 ID (영문 슬러그) *
            </label>
            <input
              type="text"
              value={personaId}
              onChange={(e) => setPersonaId(e.target.value)}
              placeholder="예: haneul"
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-paper font-mono placeholder:text-paper/35 focus:border-gold focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-paper/70 mb-1">
              페르소나 표시 이름 *
            </label>
            <input
              type="text"
              value={personaName}
              onChange={(e) => setPersonaName(e.target.value)}
              placeholder="예: 하늘"
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-paper placeholder:text-paper/35 focus:border-gold focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-paper/70 mb-1">
              기본 무대 테마
            </label>
            <select
              value={baseTheme}
              onChange={(e) => setBaseTheme(e.target.value as HoloboxPersonaId)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
            >
              {THEME_OPTIONS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Existing Holobox profiles quick fill (for updating an existing profile) */}
        {personaList && personaList.personas.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px]">
            <span className="text-paper/50 mr-1">기존 프로필 덮어쓰기:</span>
            {personaList.personas.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPersonaId(p.id);
                  setPersonaName(p.name);
                  setBaseTheme(p.base_theme);
                }}
                className={`px-2 py-0.5 rounded-md border transition-colors ${
                  personaId.trim().toLowerCase() === p.id
                    ? 'border-gold bg-gold/20 text-gold font-semibold'
                    : 'border-white/12 bg-white/[0.04] text-paper/70 hover:bg-white/[0.1]'
                }`}
              >
                {p.name} ({p.id})
              </button>
            ))}
          </div>
        )}
      </div>

      {showPreview && <HoloboxStageEmbed config={previewConfig} variant="detail" />}

      {isLoading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-paper/55">
          <Loader2 className="w-4 h-4 animate-spin text-gold" />
          저장된 에셋을 불러오는 중...
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Voice Picker */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-teal-line" />
                <h2 className="text-sm font-bold text-paper">1. 목소리 선택</h2>
                <span className="text-[11px] text-paper/50">({voiceOptions.length}건)</span>
              </div>
              {selectedVoiceAssetId && (
                <button
                  type="button"
                  onClick={() => setSelectedVoiceAssetId(null)}
                  className="text-[11px] text-paper/55 hover:text-paper"
                >
                  선택 해제
                </button>
              )}
            </div>

            {voiceOptions.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-black/25 p-4 text-xs text-paper/55 flex items-center justify-between gap-2 flex-wrap">
                <span>저장된 목소리 에셋이 없습니다. 피드 상세에서 보이스 에셋을 저장하세요.</span>
                <Link to="/saved" className="text-gold font-semibold hover:underline">
                  저장함으로 이동
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {voiceOptions.map((opt) => {
                  const active = selectedVoiceAssetId === opt.asset.id;
                  const isPlaying = playingVoiceId === opt.asset.id;
                  return (
                    <div
                      key={opt.asset.id}
                      onClick={() => {
                        const next = active ? null : opt.asset.id;
                        setSelectedVoiceAssetId(next);
                        if (next) {
                          applyHintFromMeta({
                            personaId: opt.personaId,
                            personaName: opt.personaName,
                          });
                        }
                      }}
                      className={`cursor-pointer rounded-xl border p-3 flex items-center gap-2.5 transition-colors ${
                        active
                          ? 'border-gold bg-gold/15'
                          : 'border-white/10 bg-black/25 hover:border-white/25'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-lg bg-teal/25 text-teal flex items-center justify-center shrink-0">
                        <Mic className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-paper truncate">
                          {opt.asset.name}
                        </div>
                        <div className="text-[10px] text-paper/55 truncate mt-0.5">
                          {[
                            opt.asset.kind === 'voice' ? '목소리 에셋' : '프로필 보이스',
                            opt.voiceMeta?.voice,
                            opt.voiceMeta?.tts_engine,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      {opt.voiceUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleVoiceAudio(opt.asset.id, opt.voiceUrl!);
                          }}
                          className={`p-1.5 rounded-lg border text-xs transition-colors ${
                            isPlaying
                              ? 'border-teal-line bg-teal/35 text-teal'
                              : 'border-white/15 bg-white/5 text-paper/80 hover:bg-white/15'
                          }`}
                          title="미리듣기"
                        >
                          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        </button>
                      )}
                      {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. VRM Picker */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Box className="w-4 h-4 text-gold" />
                <h2 className="text-sm font-bold text-paper">2. VRM 아바타 선택</h2>
                <span className="text-[11px] text-paper/50">({vrmOptions.length}건)</span>
              </div>
              {selectedVrmAssetId && (
                <button
                  type="button"
                  onClick={() => setSelectedVrmAssetId(null)}
                  className="text-[11px] text-paper/55 hover:text-paper"
                >
                  선택 해제
                </button>
              )}
            </div>

            {vrmOptions.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-black/25 p-4 text-xs text-paper/55 flex items-center justify-between gap-2 flex-wrap">
                <span>저장된 VRM 에셋이 없습니다. 피드 상세에서 VRM 에셋을 저장하세요.</span>
                <Link to="/saved" className="text-gold font-semibold hover:underline">
                  저장함으로 이동
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {vrmOptions.map((opt) => {
                  const active = selectedVrmAssetId === opt.asset.id;
                  return (
                    <button
                      key={opt.asset.id}
                      type="button"
                      onClick={() => {
                        const next = active ? null : opt.asset.id;
                        setSelectedVrmAssetId(next);
                        if (next) {
                          applyHintFromMeta({
                            personaId: opt.personaId,
                            personaName: opt.personaName,
                            baseTheme: opt.baseTheme,
                          });
                        }
                      }}
                      className={`text-left rounded-xl border p-3 flex items-center gap-3 transition-colors ${
                        active
                          ? 'border-gold bg-gold/15'
                          : 'border-white/10 bg-black/25 hover:border-white/25'
                      }`}
                    >
                      {opt.previewUrl ? (
                        <img
                          src={opt.previewUrl}
                          alt={opt.asset.name}
                          className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-gold/15 text-gold flex items-center justify-center shrink-0">
                          <Box className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-paper truncate">
                          {opt.asset.name}
                        </div>
                        <div className="text-[10px] text-paper/55 truncate mt-0.5">
                          {[
                            opt.asset.kind === 'vrm' ? 'VRM 에셋' : '프로필 VRM',
                            opt.expressionsCount != null ? `표정 ${opt.expressionsCount}` : null,
                            opt.springBonesCount != null ? `물리 ${opt.springBonesCount}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Prompt Picker & Editor */}
          <section className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-olive-line" />
                <h2 className="text-sm font-bold text-paper">3. 프롬프트 선택</h2>
                <span className="text-[11px] text-paper/50">({promptOptions.length}건)</span>
              </div>
              {selectedPromptAssetId && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPromptAssetId(null);
                  }}
                  className="text-[11px] text-paper/55 hover:text-paper"
                >
                  에셋 연결 해제
                </button>
              )}
            </div>

            {promptOptions.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {promptOptions.map((opt) => {
                  const active = selectedPromptAssetId === opt.asset.id;
                  return (
                    <button
                      key={opt.asset.id}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setSelectedPromptAssetId(null);
                        } else {
                          setSelectedPromptAssetId(opt.asset.id);
                          setPromptText(opt.content);
                          applyHintFromMeta({
                            personaId: opt.personaId,
                            personaName: opt.personaName,
                            baseTheme: opt.baseTheme,
                          });
                        }
                      }}
                      className={`text-left rounded-xl border p-3 space-y-1 transition-colors ${
                        active
                          ? 'border-gold bg-gold/15'
                          : 'border-white/10 bg-black/25 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-paper truncate">
                          {opt.asset.name}
                        </span>
                        {active && <Check className="w-3.5 h-3.5 text-gold shrink-0" />}
                      </div>
                      <p className="text-[11px] text-paper/55 line-clamp-2">{opt.content}</p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-paper/70">
                  적용할 프롬프트 본문 (선택한 에셋 내용 편집 또는 직접 작성 가능)
                </label>
                {promptText.trim() && !selectedPromptAssetId && (
                  <button
                    type="button"
                    disabled={savePromptAssetMut.isPending}
                    onClick={() => savePromptAssetMut.mutate()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-paper/85 disabled:opacity-50"
                  >
                    <Plus className="w-3 h-3" />
                    프롬프트 에셋으로 저장
                  </button>
                )}
              </div>
              <textarea
                rows={6}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="캐릭터 성격, 말투, 방송 컨셉, 시스템 프롬프트를 입력하거나 위에서 저장된 프롬프트 에셋을 선택하세요."
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 text-xs text-paper font-mono placeholder:text-paper/35 focus:border-gold focus:outline-none"
              />
            </div>
          </section>

          {/* Submit Panel */}
          <section className="rounded-xl border border-gold/30 bg-[#1e1910] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs text-paper/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveProfileAsset}
                  onChange={(e) => setSaveProfileAsset(e.target.checked)}
                />
                Kok 에셋 보관함에도 완성된 페르소나 프로필로 함께 저장
              </label>

              <div className="flex items-center gap-1.5 text-[11px] text-paper/60">
                <span className={selectedVoice ? 'text-teal font-semibold' : 'text-paper/35'}>
                  목소리 {selectedVoice ? '✓' : '·'}
                </span>
                <span className={selectedVrm ? 'text-gold font-semibold' : 'text-paper/35'}>
                  VRM {selectedVrm ? '✓' : '·'}
                </span>
                <span className={promptText.trim() ? 'text-olive font-semibold' : 'text-paper/35'}>
                  프롬프트 {promptText.trim() ? '✓' : '·'}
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
                ? 'Holobox 프로필에 적용하는 중...'
                : '페르소나 생성 및 Holobox 프로필 적용'}
            </button>

            {applyResult && (
              <div className="rounded-lg border border-olive-line/60 bg-olive/20 px-3.5 py-2.5 text-xs text-olive space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {applyResult.message}
                </div>
                {applyResult.uploaded_files.length > 0 && (
                  <div className="text-[11px] text-paper/75">
                    전송된 파일: {applyResult.uploaded_files.join(', ')}
                  </div>
                )}
                {applyResult.profile_path && (
                  <div className="text-[11px] font-mono text-paper/70">
                    프로필 경로: {applyResult.profile_path}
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
                    Holobox 서버에 <code className="font-mono">PUT /api/studio/personas/:personaId</code>{' '}
                    엔드포인트가 실행 중인지와 <code className="font-mono">HOLOBOX_API_BASE_URL</code> 설정을 확인하세요.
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
