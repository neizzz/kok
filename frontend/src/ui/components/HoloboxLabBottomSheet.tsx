import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Dices,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  User,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  HOLOBOX_PERSONA_LABELS,
  resolveHoloboxEmbedBaseUrl,
  type HoloboxCameraPresetId,
  type HoloboxPersonaId,
} from '../../domain/entities/artifact.ts';
import {
  resolveHoloboxLiveComposition,
  type ContentAsset,
} from '../../domain/entities/asset.ts';
import { BottomSheet } from './BottomSheet.tsx';

interface HoloboxLabBottomSheetProps {
  open: boolean;
  onClose: () => void;
  personas: ContentAsset[];
  rigs: ContentAsset[];
  cameras: ContentAsset[];
  selectedPersonaId: string | null;
  builtinPersona: HoloboxPersonaId;
  selectedRigId: string | null;
  selectedCameraId: string | null;
  onSelectPersona: (assetId: string | null) => void;
  onSelectBuiltinPersona: (personaId: HoloboxPersonaId) => void;
  onSelectRig: (assetId: string | null) => void;
  onSelectCamera: (assetId: string | null) => void;
  onResetAll: () => void;
}

const ALL_BUILTIN_PERSONAS: HoloboxPersonaId[] = ['vivi', 'ttori', 'bongpro'];

const STAGE_THEME_LABELS: Record<HoloboxPersonaId, string> = {
  vivi: '하늘',
  ttori: '노을',
  bongpro: '밤바다',
};

const QUICK_CAMERAS: Array<{ id: 'timeline' | HoloboxCameraPresetId | 'default'; label: string }> = [
  { id: 'timeline', label: '자동연출' },
  { id: 'front-close', label: '클로즈업' },
  { id: 'front-full', label: '전신' },
  { id: 'low-angle', label: '로우' },
  { id: 'orbit-right', label: '오빗' },
  { id: 'dutch-tilt', label: '틸트' },
  { id: 'default', label: '고정' },
];

const MAX_BLOB_CACHE = 24;
const labBlobCache = new Map<string, Promise<Blob>>();

function fetchLabBlob(url: string, fallbackMime: string): Promise<Blob> {
  const existing = labBlobCache.get(url);
  if (existing) return existing;

  const req = fetch(url, { credentials: 'same-origin' })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`파일을 불러오지 못했습니다 (HTTP ${res.status})`);
      }
      const raw = await res.blob();
      return raw.type ? raw : new Blob([raw], { type: fallbackMime });
    })
    .catch((err) => {
      labBlobCache.delete(url);
      throw err;
    });

  if (labBlobCache.size >= MAX_BLOB_CACHE) {
    const oldest = labBlobCache.keys().next().value;
    if (oldest) labBlobCache.delete(oldest);
  }
  labBlobCache.set(url, req);
  return req;
}

export function HoloboxLabBottomSheet({
  open,
  onClose,
  personas,
  rigs,
  cameras,
  selectedPersonaId,
  builtinPersona,
  selectedRigId,
  selectedCameraId,
  onSelectPersona,
  onSelectBuiltinPersona,
  onSelectRig,
  onSelectCamera,
  onResetAll,
}: HoloboxLabBottomSheetProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const avatarVersionRef = useRef(0);
  const rigVersionRef = useRef(0);
  const prodVersionRef = useRef(0);
  const appliedAvatarKeyRef = useRef<string | null>(null);
  const appliedRigKeyRef = useRef<string | null>(null);
  const appliedProdKeyRef = useRef<string | null>(null);

  const [pickerTab, setPickerTab] = useState<'persona' | 'rig' | 'camera'>('persona');
  const [themeOverride, setThemeOverride] = useState<HoloboxPersonaId | null>(null);
  const [playRigAudio, setPlayRigAudio] = useState(true);
  const [overlayOn, setOverlayOn] = useState(false);
  const [productionEnabled, setProductionEnabled] = useState(true);
  const [activeCam, setActiveCam] = useState<'timeline' | HoloboxCameraPresetId | 'default'>('default');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [isReady, setIsReady] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDancing, setIsDancing] = useState(false);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);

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

  const composition = useMemo(
    () =>
      resolveHoloboxLiveComposition({
        personaAsset: selectedPersona,
        builtinPersona,
        rigAsset: selectedRig,
        cameraAsset: selectedCamera,
        themeOverride,
      }),
    [selectedPersona, builtinPersona, selectedRig, selectedCamera, themeOverride],
  );

  const initialPersonaOnOpenRef = useRef<HoloboxPersonaId>(builtinPersona);
  const initialHasVrmOnOpenRef = useRef<boolean>(Boolean(composition.vrmUrl));
  const wasOpenRef = useRef(false);

  if (open && !wasOpenRef.current) {
    wasOpenRef.current = true;
    initialPersonaOnOpenRef.current = composition.personaId;
    initialHasVrmOnOpenRef.current = Boolean(composition.vrmUrl);
    appliedAvatarKeyRef.current = composition.vrmUrl ? null : `builtin::${composition.personaId}`;
  } else if (!open && wasOpenRef.current) {
    wasOpenRef.current = false;
  }

  const baseEmbedUrl = useMemo(() => {
    const viewerHostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const viewerProtocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';
    const configuredBaseUrl =
      (import.meta.env.VITE_HOLOBOX_EMBED_URL as string | undefined)?.trim() || undefined;

    return resolveHoloboxEmbedBaseUrl({
      viewerHostname,
      viewerProtocol,
      configuredBaseUrl,
    });
  }, []);

  // Stable iframe src so switching assets applies live via postMessage without reloading the 3D scene
  const { iframeSrc, targetOrigin } = useMemo(() => {
    const initialPersona = initialPersonaOnOpenRef.current;
    const initialHasVrm = initialHasVrmOnOpenRef.current;

    const url = new URL(baseEmbedUrl);
    url.searchParams.set('persona', initialPersona);
    url.searchParams.set('theme', initialPersona);
    url.searchParams.set('overlay', '0');
    url.searchParams.set('fit', 'fill');
    url.searchParams.set('align', 'auto');
    if (initialHasVrm) {
      url.searchParams.set('deferAvatar', '1');
    }
    if (reloadNonce > 0) {
      url.searchParams.set('r', String(reloadNonce));
    }
    return {
      iframeSrc: url.toString(),
      targetOrigin: url.origin,
    };
  }, [baseEmbedUrl, open, reloadNonce]);

  const externalHref = useMemo(() => {
    const extUrl = new URL(baseEmbedUrl);
    extUrl.searchParams.set('persona', composition.personaId);
    extUrl.searchParams.set('theme', composition.theme);
    extUrl.searchParams.set('overlay', overlayOn ? '1' : '0');
    extUrl.searchParams.set('fit', 'fill');
    extUrl.searchParams.set('align', 'auto');
    return extUrl.toString();
  }, [baseEmbedUrl, composition.personaId, composition.theme, overlayOn]);

  // Reset iframe sync flags when closing or reloading
  useEffect(() => {
    if (!open) {
      setIsReady(false);
      setAvatarStatus('loading');
      setErrorMessage(null);
      setStatusMessage(null);
      setIsDancing(false);
      setIsPlayingVoice(false);
      appliedAvatarKeyRef.current = null;
      appliedRigKeyRef.current = null;
      appliedProdKeyRef.current = null;
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current.currentTime = 0;
      }
    }
  }, [open, reloadNonce]);

  const postCommand = useCallback(
    (payload: Record<string, unknown>) => {
      const targetWindow = iframeRef.current?.contentWindow;
      if (!targetWindow) return;
      targetWindow.postMessage(
        {
          source: 'holobox-stage-embed',
          version: 1,
          ...payload,
        },
        targetOrigin,
      );
    },
    [targetOrigin],
  );

  // Listen for Holobox stage postMessage events
  useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== targetOrigin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as Record<string, unknown> | null;
      if (!data || data.source !== 'holobox-stage-embed' || data.version !== 1) return;

      const type = data.type;
      const state = data.state as Record<string, unknown> | undefined;

      if (type === 'ready' || type === 'state') {
        setIsReady(true);
        if (state && typeof state.avatarStatus === 'string') {
          if (
            state.avatarStatus === 'loading' ||
            state.avatarStatus === 'ready' ||
            state.avatarStatus === 'error'
          ) {
            setAvatarStatus(state.avatarStatus);
            if (state.avatarStatus === 'ready') {
              setErrorMessage(null);
              setStatusMessage(null);
            }
          }
        }
      } else if (type === 'gesture-started') {
        setIsDancing(true);
      } else if (type === 'gesture-finished') {
        setIsDancing(false);
      } else if (type === 'error' && data.code === 'avatar-load-failed') {
        setAvatarStatus('error');
        setStatusMessage(null);
        setErrorMessage(
          typeof data.message === 'string' && data.message
            ? data.message
            : 'Holobox 무대에 아바타/모션을 적용하지 못했습니다.',
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, targetOrigin]);

  // 1) Live apply Persona (VRM or built-in persona)
  useEffect(() => {
    if (!open || !isReady) return;
    const avatarKey = composition.vrmUrl
      ? `vrm::${composition.vrmUrl}::${composition.avatarLabel}`
      : `builtin::${composition.personaId}`;
    if (appliedAvatarKeyRef.current === avatarKey) return;
    appliedAvatarKeyRef.current = avatarKey;

    const version = ++avatarVersionRef.current;
    setErrorMessage(null);

    if (composition.vrmUrl) {
      setAvatarStatus('loading');
      setStatusMessage(`VRM 불러오는 중 · ${composition.avatarLabel}`);
      void fetchLabBlob(composition.vrmUrl, 'model/gltf-binary').then(
        (blob) => {
          if (avatarVersionRef.current !== version) return;
          setStatusMessage(`무대에 VRM 적용 중 · ${composition.avatarLabel}`);
          appliedRigKeyRef.current = null; // Re-apply active VRMA once new VRM finishes loading
          postCommand({
            type: 'set-avatar',
            avatar: blob,
            label: composition.avatarLabel,
            theme: composition.theme,
          });
        },
        (err: unknown) => {
          if (avatarVersionRef.current !== version) return;
          setAvatarStatus('error');
          setStatusMessage(null);
          setErrorMessage(err instanceof Error ? err.message : 'VRM 파일을 불러오지 못했습니다.');
        },
      );
    } else {
      setAvatarStatus('loading');
      setStatusMessage(`${HOLOBOX_PERSONA_LABELS[composition.personaId]} 아바타 전환 중...`);
      appliedRigKeyRef.current = null;
      postCommand({
        type: 'set-persona',
        personaId: composition.personaId,
        syncStageTheme: false,
      });
    }
  }, [
    open,
    isReady,
    composition.vrmUrl,
    composition.avatarLabel,
    composition.personaId,
    composition.theme,
    postCommand,
  ]);

  // 2) Live apply Stage Theme
  useEffect(() => {
    if (!open || !isReady) return;
    postCommand({ type: 'set-stage', theme: composition.theme });
  }, [open, isReady, composition.theme, postCommand]);

  // 3) Live apply Camera & Stage Production (spec + backdrop + camera timeline)
  useEffect(() => {
    if (!open || !isReady) return;
    const prodKey = productionEnabled
      ? `${selectedCamera?.id ?? 'none'}::${composition.backdropUrl ?? ''}::${Boolean(composition.cameraTimeline)}::${Boolean(composition.stageSpec)}`
      : 'disabled';
    if (appliedProdKeyRef.current === prodKey) return;
    appliedProdKeyRef.current = prodKey;

    const version = ++prodVersionRef.current;

    if (!productionEnabled || (!composition.stageSpec && !composition.cameraTimeline && !composition.backdropUrl)) {
      setActiveCam('default');
      postCommand({
        type: 'set-production',
        stageSpec: null,
        backdrop: null,
        cameraTimeline: null,
        resetClock: false,
      });
      return;
    }

    const applyProd = async () => {
      let backdropBlob: Blob | null = null;
      if (composition.backdropUrl) {
        try {
          backdropBlob = await fetchLabBlob(composition.backdropUrl, 'image/png');
        } catch {
          backdropBlob = null;
        }
      }
      if (prodVersionRef.current !== version) return;
      setActiveCam(composition.cameraTimeline ? 'timeline' : 'default');
      postCommand({
        type: 'set-production',
        stageSpec: composition.stageSpec ?? null,
        backdrop: backdropBlob,
        cameraTimeline: composition.cameraTimeline ?? null,
        resetClock: true,
      });
    };

    void applyProd();
  }, [
    open,
    isReady,
    productionEnabled,
    selectedCamera?.id,
    composition.stageSpec,
    composition.cameraTimeline,
    composition.backdropUrl,
    postCommand,
  ]);

  // 4) Live apply Shorts Rig (VRMA + optional audio) once avatar is ready
  useEffect(() => {
    if (!open || !isReady || avatarStatus !== 'ready') return;
    const rigKey = composition.vrmaUrl
      ? `vrma::${composition.vrmaUrl}::${playRigAudio ? (composition.rigAudioUrl ?? '') : 'muted'}`
      : 'none';
    if (appliedRigKeyRef.current === rigKey) return;
    appliedRigKeyRef.current = rigKey;

    const version = ++rigVersionRef.current;

    if (!composition.vrmaUrl) {
      setIsDancing(false);
      postCommand({ type: 'stop' });
      return;
    }

    const applyRig = async () => {
      setStatusMessage(`리깅 모션 적용 중 · ${selectedRig?.name ?? 'VRMA'}`);
      try {
        const vrmaBlob = await fetchLabBlob(composition.vrmaUrl!, 'model/gltf-binary');
        let audioBlob: Blob | null = null;
        if (playRigAudio && composition.rigAudioUrl) {
          const mime = composition.rigAudioUrl.toLowerCase().endsWith('.wav')
            ? 'audio/wav'
            : 'audio/mpeg';
          audioBlob = await fetchLabBlob(composition.rigAudioUrl, mime).catch(() => null);
        }
        if (rigVersionRef.current !== version) return;
        setStatusMessage(null);
        setIsDancing(true);
        postCommand({
          type: 'play-vrma',
          motion: vrmaBlob,
          loop: true,
          ...(audioBlob ? { audio: audioBlob } : {}),
        });
      } catch (err) {
        if (rigVersionRef.current !== version) return;
        setStatusMessage(null);
        setErrorMessage(err instanceof Error ? err.message : 'VRMA 모션을 불러오지 못했습니다.');
      }
    };

    void applyRig();
  }, [
    open,
    isReady,
    avatarStatus,
    composition.vrmaUrl,
    composition.rigAudioUrl,
    playRigAudio,
    selectedRig?.name,
    postCommand,
  ]);

  const handleTogglePlayRig = () => {
    if (isDancing) {
      setIsDancing(false);
      postCommand({ type: 'stop' });
      return;
    }
    if (composition.vrmaUrl) {
      appliedRigKeyRef.current = null;
      // Trigger re-application
      const version = ++rigVersionRef.current;
      void fetchLabBlob(composition.vrmaUrl, 'model/gltf-binary').then(async (vrmaBlob) => {
        let audioBlob: Blob | null = null;
        if (playRigAudio && composition.rigAudioUrl) {
          const mime = composition.rigAudioUrl.toLowerCase().endsWith('.wav')
            ? 'audio/wav'
            : 'audio/mpeg';
          audioBlob = await fetchLabBlob(composition.rigAudioUrl, mime).catch(() => null);
        }
        if (rigVersionRef.current !== version) return;
        setIsDancing(true);
        postCommand({
          type: 'play-vrma',
          motion: vrmaBlob,
          loop: true,
          ...(audioBlob ? { audio: audioBlob } : {}),
        });
      });
    } else {
      setIsDancing(true);
      postCommand({ type: 'play-dance', loop: true });
    }
  };

  const handleToggleVoice = () => {
    const el = voiceAudioRef.current;
    if (!el || !composition.voiceUrl) return;
    if (isPlayingVoice) {
      el.pause();
      setIsPlayingVoice(false);
      return;
    }
    el.currentTime = 0;
    void el.play().then(() => {
      setIsPlayingVoice(true);
      if (!isDancing) {
        postCommand({
          type: 'play-speech-motion',
          durationMs: Math.max(2500, Math.round((el.duration || 4) * 1000)),
          plan: [
            {
              start: 0.05,
              end: 0.45,
              look: 'camera',
              hand: { side: 'right', target: 'camera', reach: 0.65 },
            },
            { start: 0.55, end: 0.92, look: 'camera', hand: null },
          ],
        });
      }
    });
  };

  const handleCameraSelect = (cam: 'timeline' | HoloboxCameraPresetId | 'default') => {
    setActiveCam(cam);
    if (cam === 'default') {
      postCommand({ type: 'set-camera-timeline', timeline: null });
    } else if (cam === 'timeline') {
      if (composition.cameraTimeline) {
        postCommand({ type: 'set-camera-timeline', timeline: composition.cameraTimeline });
      } else {
        postCommand({ type: 'set-camera-preset', preset: 'auto-showcase', duration: 20 });
      }
    } else {
      postCommand({ type: 'set-camera-preset', preset: cam, transition: 'smooth', duration: 8 });
    }
  };

  const handleToggleOverlay = () => {
    const next = !overlayOn;
    setOverlayOn(next);
    postCommand({
      type: 'set-overlay',
      visible: next,
      phase: next ? 'speaking' : 'waiting',
      chat: [
        { displayName: '스튜디오테스터', text: `${composition.avatarLabel} 조합 실험 중!` },
        { displayName: '별빛라떼', text: '무대 연출이랑 모션 조합 너무 좋아요!', amountKrw: 10000 },
      ],
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="full"
      tone="dark"
      bodyClassName="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden"
      title={
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-gold shrink-0" />
          <span className="truncate">Holobox 실시간 조합 실험실</span>
          <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/15 border border-gold/30 text-[11px] font-medium text-gold shrink-0">
            {composition.avatarLabel}
            {selectedRig ? ` · ${selectedRig.name}` : ''}
            {selectedCamera ? ` · ${selectedCamera.name}` : ''}
          </span>
        </div>
      }
      headerActions={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setThemeOverride(null);
              setProductionEnabled(true);
              onResetAll();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-[11px] font-medium text-paper/80 transition-colors"
            title="조합 선택 초기화"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">초기화</span>
          </button>
          <button
            type="button"
            onClick={() => {
              initialPersonaOnOpenRef.current = composition.personaId;
              initialHasVrmOnOpenRef.current = Boolean(composition.vrmUrl);
              appliedAvatarKeyRef.current = composition.vrmUrl
                ? null
                : `builtin::${composition.personaId}`;
              appliedRigKeyRef.current = null;
              appliedProdKeyRef.current = null;
              setIsReady(false);
              setAvatarStatus('loading');
              setReloadNonce((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-[11px] font-medium text-paper/80 transition-colors"
            title="무대 새로고침"
          >
            <RefreshCw className="w-3 h-3" />
            <span className="hidden sm:inline">새로고침</span>
          </button>
          <a
            href={externalHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-[11px] font-medium text-paper/80 transition-colors"
            title="Holobox 새 탭에서 열기"
          >
            <ExternalLink className="w-3 h-3" />
            <span className="hidden sm:inline">새 탭</span>
          </a>
        </div>
      }
    >
      {/* Hidden audio element for Persona Voice playback */}
      {composition.voiceUrl && (
        <audio
          ref={voiceAudioRef}
          src={composition.voiceUrl}
          onEnded={() => setIsPlayingVoice(false)}
          onPause={() => setIsPlayingVoice(false)}
          className="hidden"
        />
      )}

      {/* LEFT / TOP: Wide Holobox Stage Viewport + Live Controls */}
      <div className="shrink-0 lg:col-span-8 flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0d0c09]">
        <div className="relative w-full h-[36dvh] sm:h-[44dvh] lg:h-auto lg:flex-1 min-h-[220px] bg-black">
          <iframe
            ref={iframeRef}
            src={iframeSrc}
            onLoad={() => {
              if (!isReady) {
                postCommand({ type: 'get-state' });
              }
            }}
            title="Holobox 실시간 조합 실험 무대"
            allow="autoplay"
            className="w-full h-full border-0 block"
          />

          {(avatarStatus === 'loading' || statusMessage) && (
            <div className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-charcoal/85 border border-white/10 text-paper text-[11px] font-medium backdrop-blur-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-gold" />
              {statusMessage || 'Holobox 무대 준비 중...'}
            </div>
          )}

          {errorMessage && (
            <div className="absolute bottom-3 inset-x-3 sm:inset-x-auto sm:left-3 max-w-md flex items-center gap-2 px-3 py-2 rounded-lg bg-clay/90 text-white text-xs font-medium backdrop-blur-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="flex-1 break-words">{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-[11px] underline shrink-0"
              >
                닫기
              </button>
            </div>
          )}

          {/* Optional Persona Illustration mini-reference badge */}
          {composition.illustrationUrl && (
            <a
              href={composition.illustrationUrl}
              target="_blank"
              rel="noreferrer"
              title="페르소나 일러스트 원본 보기"
              className="hidden sm:block absolute bottom-3 right-3 group rounded-lg overflow-hidden border border-white/25 shadow-lg bg-black/70 hover:border-gold transition-colors"
            >
              <img
                src={composition.illustrationUrl}
                alt={`${composition.avatarLabel} 일러스트`}
                className="w-16 h-20 object-cover"
              />
              <div className="px-1.5 py-0.5 text-[9px] font-semibold text-paper/85 bg-black/75 text-center">
                일러스트
              </div>
            </a>
          )}
        </div>

        {/* Live Stage Control Bar */}
        <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#191611] border-t border-white/10 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Motion / Voice / Audio */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleTogglePlayRig}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                  isDancing
                    ? 'bg-clay/25 text-clay-line border border-clay/50 hover:bg-clay/35'
                    : 'bg-gold text-ink hover:opacity-90'
                }`}
              >
                {isDancing ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {isDancing ? '모션 정지' : composition.vrmaUrl ? 'VRMA 재생' : '기본 춤'}
              </button>

              {composition.rigAudioUrl && (
                <button
                  type="button"
                  onClick={() => setPlayRigAudio((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors ${
                    playRigAudio
                      ? 'bg-white/10 border-white/20 text-paper'
                      : 'bg-transparent border-white/10 text-paper/45'
                  }`}
                  title="리깅 오디오 동시 재생"
                >
                  {playRigAudio ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                  리깅음
                </button>
              )}

              {composition.voiceUrl && (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition-colors ${
                    isPlayingVoice
                      ? 'bg-teal/35 border-teal-line/60 text-teal-tint'
                      : 'bg-teal/20 border-teal/40 text-paper hover:bg-teal/30'
                  }`}
                >
                  {isPlayingVoice ? <Pause className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  {isPlayingVoice ? '음성 정지' : '페르소나 음성'}
                </button>
              )}
            </div>

            {/* Stage Theme & Effects */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex items-center rounded-md bg-black/40 p-0.5 border border-white/10">
                {ALL_BUILTIN_PERSONAS.map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setThemeOverride(tid)}
                    className={`px-2 py-1 rounded text-[10px] font-semibold transition-colors ${
                      composition.theme === tid
                        ? 'bg-gold text-ink'
                        : 'text-paper/60 hover:text-paper'
                    }`}
                  >
                    {STAGE_THEME_LABELS[tid]}
                  </button>
                ))}
              </div>

              {(composition.stageSpec || composition.backdropUrl || composition.cameraTimeline) && (
                <button
                  type="button"
                  onClick={() => setProductionEnabled((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    productionEnabled
                      ? 'bg-gold/20 text-gold border-gold/40'
                      : 'bg-white/5 text-paper/55 border-white/10'
                  }`}
                >
                  <Wand2 className="w-3 h-3" />
                  연출
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleOverlay}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  overlayOn
                    ? 'bg-olive/25 text-olive-line border-olive/50'
                    : 'bg-white/5 text-paper/65 border-white/10'
                }`}
              >
                <Layers className="w-3 h-3" />
                오버레이
              </button>

              <button
                type="button"
                onClick={() =>
                  postCommand({
                    type: 'play-speech-motion',
                    durationMs: 3600,
                    plan: [
                      {
                        start: 0.05,
                        end: 0.45,
                        look: 'camera',
                        hand: { side: 'right', target: 'camera', reach: 0.7 },
                      },
                      { start: 0.55, end: 0.9, look: 'camera', hand: null },
                    ],
                  })
                }
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-paper/75 border border-white/10 text-[11px]"
              >
                <MessageSquare className="w-3 h-3" />
                몸짓
              </button>

              <button
                type="button"
                onClick={() =>
                  postCommand({
                    type: 'trigger-super-chat',
                    alert: { displayName: '별빛라떼', amountKrw: 10000 },
                    playSound: false,
                  })
                }
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gold/15 hover:bg-gold/25 text-gold border border-gold/30 text-[11px]"
              >
                <Sparkles className="w-3 h-3" />
                슈퍼챗
              </button>

              <button
                type="button"
                onClick={() => postCommand({ type: 'spin-roulette' })}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-paper/75 border border-white/10 text-[11px]"
              >
                <Dices className="w-3 h-3" />
                룰렛
              </button>
            </div>
          </div>

          {/* Quick Camera Override Row */}
          <div className="flex items-center gap-1 flex-wrap pt-1.5 border-t border-white/10">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-paper/55 mr-1">
              <Camera className="w-3 h-3 text-gold" />
              카메라
            </span>
            {QUICK_CAMERAS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => handleCameraSelect(cam.id)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                  activeCam === cam.id
                    ? 'bg-gold text-ink font-semibold'
                    : 'bg-white/5 text-paper/65 hover:bg-white/10'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT / BOTTOM: Real-Time Asset Combination Switcher */}
      <div className="flex-1 min-h-0 lg:col-span-4 flex flex-col bg-[#16140f]">
        {/* Category Switch Tabs */}
        <div className="shrink-0 grid grid-cols-3 gap-1 p-2.5 border-b border-white/10 bg-[#1c1912]">
          <button
            type="button"
            onClick={() => setPickerTab('persona')}
            className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
              pickerTab === 'persona'
                ? 'bg-gold text-ink'
                : 'bg-white/[0.04] text-paper/70 hover:bg-white/[0.08]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            페르소나 ({personas.length})
          </button>
          <button
            type="button"
            onClick={() => setPickerTab('rig')}
            className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
              pickerTab === 'rig'
                ? 'bg-gold text-ink'
                : 'bg-white/[0.04] text-paper/70 hover:bg-white/[0.08]'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            리깅 ({rigs.length})
          </button>
          <button
            type="button"
            onClick={() => setPickerTab('camera')}
            className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
              pickerTab === 'camera'
                ? 'bg-gold text-ink'
                : 'bg-white/[0.04] text-paper/70 hover:bg-white/[0.08]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            카메라 ({cameras.length})
          </button>
        </div>

        {/* Scrollable Picker List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {pickerTab === 'persona' && (
            <>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/45 mb-1.5">
                  기본 방송인
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ALL_BUILTIN_PERSONAS.map((pid) => {
                    const active = !selectedPersonaId && builtinPersona === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          onSelectPersona(null);
                          onSelectBuiltinPersona(pid);
                        }}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          active
                            ? 'border-gold bg-gold/20 text-gold'
                            : 'border-white/10 bg-white/[0.03] text-paper/75 hover:bg-white/[0.08]'
                        }`}
                      >
                        {HOLOBOX_PERSONA_LABELS[pid]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/45">
                  영구 저장된 페르소나 프로필
                </div>
                {personas.length === 0 ? (
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-paper/50">
                    저장된 페르소나 프로필이 아직 없습니다.
                  </div>
                ) : (
                  personas.map((item) => {
                    const active = selectedPersonaId === item.id;
                    const pd = item.data.persona;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectPersona(active ? null : item.id)}
                        className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-gold bg-gold/15'
                            : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                        }`}
                      >
                        {item.thumbnail_url ? (
                          <img
                            src={item.thumbnail_url}
                            alt={item.name}
                            className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                            <User className="w-5 h-5 text-paper/50" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-paper truncate">{item.name}</div>
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                pd?.vrm
                                  ? 'bg-gold/25 text-gold'
                                  : 'bg-white/5 text-paper/30'
                              }`}
                            >
                              VRM
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                pd?.voice
                                  ? 'bg-teal/30 text-teal-tint'
                                  : 'bg-white/5 text-paper/30'
                              }`}
                            >
                              음성
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                pd?.illustration
                                  ? 'bg-olive/30 text-olive-tint'
                                  : 'bg-white/5 text-paper/30'
                              }`}
                            >
                              일러스트
                            </span>
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}

          {pickerTab === 'rig' && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onSelectRig(null)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  !selectedRigId
                    ? 'border-gold bg-gold/15 text-gold'
                    : 'border-white/10 bg-white/[0.03] text-paper/70 hover:bg-white/[0.07]'
                }`}
              >
                <span>리깅 모션 없음 (대기 / 기본 춤)</span>
                {!selectedRigId && <Check className="w-4 h-4 text-gold" />}
              </button>

              {rigs.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-paper/50">
                  저장된 쇼츠 리깅이 아직 없습니다.
                </div>
              ) : (
                rigs.map((item) => {
                  const active = selectedRigId === item.id;
                  const rd = item.data.rig;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectRig(active ? null : item.id)}
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-gold bg-gold/15'
                          : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                      }`}
                    >
                      {item.thumbnail_url ? (
                        <img
                          src={item.thumbnail_url}
                          alt={item.name}
                          className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                          <Music className="w-5 h-5 text-paper/50" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-paper truncate">{item.name}</div>
                        <div className="flex items-center gap-1.5 mt-1 text-[10px] text-paper/60 flex-wrap">
                          {rd?.vrma ? (
                            <span className="px-1.5 py-0.5 rounded bg-gold/20 text-gold font-semibold">
                              VRMA
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-white/5 text-paper/35">
                              VRMA 없음
                            </span>
                          )}
                          {rd?.audio && (
                            <span className="px-1.5 py-0.5 rounded bg-teal/25 text-teal-tint font-semibold">
                              오디오
                            </span>
                          )}
                          {rd?.estimated_bpm && <span>{Math.round(rd.estimated_bpm)} BPM</span>}
                          {rd?.duration_sec ? <span>{rd.duration_sec.toFixed(1)}초</span> : null}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {pickerTab === 'camera' && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onSelectCamera(null)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  !selectedCameraId
                    ? 'border-gold bg-gold/15 text-gold'
                    : 'border-white/10 bg-white/[0.03] text-paper/70 hover:bg-white/[0.07]'
                }`}
              >
                <span>카메라·무대 연출 없음 (기본 무대)</span>
                {!selectedCameraId && <Check className="w-4 h-4 text-gold" />}
              </button>

              {cameras.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-paper/50">
                  저장된 카메라·무대 연출이 아직 없습니다.
                </div>
              ) : (
                cameras.map((item) => {
                  const active = selectedCameraId === item.id;
                  const cd = item.data.camera;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setProductionEnabled(true);
                        onSelectCamera(active ? null : item.id);
                      }}
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-gold bg-gold/15'
                          : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                      }`}
                    >
                      {item.thumbnail_url ? (
                        <img
                          src={item.thumbnail_url}
                          alt={item.name}
                          className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                          <Camera className="w-5 h-5 text-paper/50" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-paper truncate">{item.name}</div>
                        <div className="flex items-center gap-1.5 mt-1 text-[10px] text-paper/60 flex-wrap">
                          {cd?.cue_count ? (
                            <span className="px-1.5 py-0.5 rounded bg-gold/20 text-gold font-semibold">
                              카메라 {cd.cue_count}컷
                            </span>
                          ) : null}
                          {cd?.stage_spec && (
                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-paper/80 font-semibold">
                              조명·FX
                            </span>
                          )}
                          {cd?.backdrop && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-olive/25 text-olive-tint font-semibold">
                              <ImageIcon className="w-2.5 h-2.5" />
                              배경
                            </span>
                          )}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
