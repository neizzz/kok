import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Dices,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquare,
  Music,
  RefreshCw,
  Sparkles,
  Square,
  Wand2,
} from 'lucide-react';
import {
  buildHoloboxEmbedExternalHref,
  buildHoloboxEmbedIframeSrc,
  HOLOBOX_PERSONA_LABELS,
  resolveHoloboxEmbedBaseUrl,
  type HoloboxCameraPresetId,
  type HoloboxEmbedConfig,
  type HoloboxPersonaId,
} from '../../domain/entities/artifact.ts';

interface HoloboxStageEmbedProps {
  config: HoloboxEmbedConfig;
  variant?: 'card' | 'detail';
  disablePointerEvents?: boolean;
}

const ALL_PERSONAS: HoloboxPersonaId[] = ['vivi', 'ttori', 'bongpro'];
const STAGE_THEME_LABELS: Record<HoloboxPersonaId, string> = {
  vivi: '하늘',
  ttori: '노을',
  bongpro: '밤바다',
};

const QUICK_CAMERAS: { id: 'timeline' | HoloboxCameraPresetId | 'default'; label: string }[] = [
  { id: 'timeline', label: '자동연출' },
  { id: 'front-close', label: '클로즈업' },
  { id: 'front-full', label: '전신' },
  { id: 'low-angle', label: '로우' },
  { id: 'orbit-right', label: '오빗' },
  { id: 'dutch-tilt', label: '틸트' },
  { id: 'default', label: '고정' },
];

const MAX_CACHED_BLOBS = 8;
const binaryBlobCache = new Map<string, Promise<Blob>>();

function fetchBinaryBlobCached(
  url: string,
  fallbackMime: string,
  forceReload = false,
): Promise<Blob> {
  if (forceReload) {
    binaryBlobCache.delete(url);
  }
  const existing = binaryBlobCache.get(url);
  if (existing) {
    return existing;
  }

  const request = fetch(url, { credentials: 'same-origin' })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`파일을 불러오지 못했습니다 (HTTP ${response.status})`);
      }
      const raw = await response.blob();
      return raw.type ? raw : new Blob([raw], { type: fallbackMime });
    })
    .catch((err) => {
      binaryBlobCache.delete(url);
      throw err;
    });

  if (binaryBlobCache.size >= MAX_CACHED_BLOBS) {
    const oldestKey = binaryBlobCache.keys().next().value;
    if (oldestKey) binaryBlobCache.delete(oldestKey);
  }
  binaryBlobCache.set(url, request);
  return request;
}

export function HoloboxStageEmbed({
  config,
  variant = 'card',
  disablePointerEvents = false,
}: HoloboxStageEmbedProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const autoPlayedRef = useRef(false);
  const sentVrmKeyRef = useRef<string | null>(null);
  const sentProdKeyRef = useRef<string | null>(null);
  const sentVrmaKeyRef = useRef<string | null>(null);

  const cameraOptions = config.cameraOptions && config.cameraOptions.length > 0 ? config.cameraOptions : null;
  const initialCameraOptionId = cameraOptions
    ? (config.defaultCameraId ??
      cameraOptions.find((o) => o.isDefault)?.id ??
      cameraOptions.find((o) => o.mode === 'fixed')?.id ??
      cameraOptions[0].id)
    : null;
  const isNonFullBody = Boolean(config.bodyFraming && config.bodyFraming !== 'full_body');

  const isCustomVrm = Boolean(config.vrmUrl);
  const hasProduction = Boolean(
    config.stageProduction || config.backdropUrl || config.cameraTimeline || cameraOptions || config.vrmaUrl,
  );

  const [isReady, setIsReady] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [activePersona, setActivePersona] = useState<HoloboxPersonaId>(config.persona);
  const [activeTheme, setActiveTheme] = useState<HoloboxPersonaId>(config.theme);
  const [overlayOn, setOverlayOn] = useState<boolean>(config.overlay);
  const [isDancing, setIsDancing] = useState(false);
  const [productionEnabled, setProductionEnabled] = useState(true);
  const [activeCamOptionId, setActiveCamOptionId] = useState<string | null>(initialCameraOptionId);
  const [activeCam, setActiveCam] = useState<'timeline' | HoloboxCameraPresetId | 'default'>(
    config.cameraTimeline ? 'timeline' : 'default',
  );

  const [vrmBlob, setVrmBlob] = useState<Blob | null>(null);
  const [vrmaBlob, setVrmaBlob] = useState<Blob | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [backdropBlob, setBackdropBlob] = useState<Blob | null>(null);
  const [vrmDownloadState, setVrmDownloadState] = useState<'idle' | 'downloading' | 'loaded' | 'error'>(
    isCustomVrm ? 'downloading' : 'idle',
  );
  const [vrmError, setVrmError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const { src, externalHref, targetOrigin } = useMemo(() => {
    const viewerHostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const viewerProtocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';
    const viewerOrigin = typeof window !== 'undefined' ? window.location.origin : undefined;
    const configuredBaseUrl =
      (import.meta.env.VITE_HOLOBOX_EMBED_URL as string | undefined)?.trim() || undefined;

    const baseUrl = resolveHoloboxEmbedBaseUrl({
      explicitUrl: config.embedUrl,
      viewerHostname,
      viewerProtocol,
      configuredBaseUrl,
    });
    const built = buildHoloboxEmbedIframeSrc(config, baseUrl);
    const ext = buildHoloboxEmbedExternalHref(config, baseUrl, viewerOrigin);
    return { src: built.src, externalHref: ext, targetOrigin: built.targetOrigin };
  }, [config]);

  useEffect(() => {
    setIsReady(false);
    setAvatarStatus('loading');
    setActivePersona(config.persona);
    setActiveTheme(config.theme);
    setOverlayOn(config.overlay);
    setIsDancing(false);
    setProductionEnabled(true);
    setActiveCamOptionId(initialCameraOptionId);
    setActiveCam(config.cameraTimeline ? 'timeline' : 'default');
    setVrmError(null);
    autoPlayedRef.current = false;
    sentVrmKeyRef.current = null;
    sentProdKeyRef.current = null;
    sentVrmaKeyRef.current = null;
  }, [src, config.persona, config.theme, config.overlay, config.cameraTimeline, initialCameraOptionId]);

  // Fetch custom VRM blob
  useEffect(() => {
    if (!config.vrmUrl) {
      setVrmBlob(null);
      setVrmDownloadState('idle');
      setVrmError(null);
      return;
    }

    let cancelled = false;
    setVrmBlob(null);
    setVrmDownloadState('downloading');
    setVrmError(null);
    sentVrmKeyRef.current = null;

    void fetchBinaryBlobCached(config.vrmUrl, 'model/gltf-binary', reloadNonce > 0).then(
      (blob) => {
        if (cancelled) return;
        setVrmBlob(blob);
        setVrmDownloadState('loaded');
      },
      (err: unknown) => {
        if (cancelled) return;
        setVrmDownloadState('error');
        setAvatarStatus('error');
        setVrmError(err instanceof Error ? err.message : 'VRM 파일을 불러오지 못했습니다.');
      },
    );

    return () => {
      cancelled = true;
    };
  }, [config.vrmUrl, reloadNonce]);

  // Fetch optional VRMA / Backdrop / Audio blobs in parallel
  useEffect(() => {
    let cancelled = false;
    setVrmaBlob(null);
    setAudioBlob(null);
    setBackdropBlob(null);
    sentProdKeyRef.current = null;
    sentVrmaKeyRef.current = null;

    if (config.vrmaUrl) {
      void fetchBinaryBlobCached(config.vrmaUrl, 'model/gltf-binary', reloadNonce > 0)
        .then((blob) => {
          if (!cancelled) setVrmaBlob(blob);
        })
        .catch(() => {});
    }
    if (config.audioUrl) {
      const mime = config.audioUrl.toLowerCase().endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
      void fetchBinaryBlobCached(config.audioUrl, mime, reloadNonce > 0)
        .then((blob) => {
          if (!cancelled) setAudioBlob(blob);
        })
        .catch(() => {});
    }
    if (config.backdropUrl) {
      void fetchBinaryBlobCached(config.backdropUrl, 'image/png', reloadNonce > 0)
        .then((blob) => {
          if (!cancelled) setBackdropBlob(blob);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [config.vrmaUrl, config.audioUrl, config.backdropUrl, reloadNonce]);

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

  useEffect(() => {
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
              setVrmError(null);
            }
          }
        }
        if (
          state &&
          typeof state.personaId === 'string' &&
          (state.personaId === 'vivi' ||
            state.personaId === 'ttori' ||
            state.personaId === 'bongpro')
        ) {
          setActivePersona(state.personaId);
        }
        if (
          state &&
          typeof state.stageTheme === 'string' &&
          (state.stageTheme === 'vivi' ||
            state.stageTheme === 'ttori' ||
            state.stageTheme === 'bongpro')
        ) {
          setActiveTheme(state.stageTheme);
        }
      } else if (type === 'gesture-started') {
        setIsDancing(true);
      } else if (type === 'gesture-finished') {
        setIsDancing(false);
      } else if (type === 'error' && data.code === 'avatar-load-failed') {
        setAvatarStatus('error');
        setVrmError(
          typeof data.message === 'string' && data.message
            ? data.message
            : 'Holobox 무대에 VRM/모션을 로드하지 못했습니다.',
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [targetOrigin]);

  // Send custom VRM avatar when ready
  useEffect(() => {
    if (!config.vrmUrl || !isReady || !vrmBlob) return;
    const sendKey = `${src}::${config.vrmUrl}::${reloadNonce}`;
    if (sentVrmKeyRef.current === sendKey) return;
    sentVrmKeyRef.current = sendKey;

    setAvatarStatus('loading');
    setVrmError(null);
    postCommand({
      type: 'set-avatar',
      avatar: vrmBlob,
      label: config.customAvatarName,
      theme: config.theme,
    });
  }, [config.vrmUrl, config.customAvatarName, config.theme, isReady, vrmBlob, src, reloadNonce, postCommand]);

  // Send stage production spec + backdrop + camera timeline when ready
  useEffect(() => {
    if (!isReady) return;
    const defaultOptionTimeline = cameraOptions
      ? (cameraOptions.find((o) => o.id === initialCameraOptionId)?.timeline ?? cameraOptions[0]?.timeline ?? null)
      : null;
    const initialTimeline = defaultOptionTimeline ?? config.cameraTimeline ?? null;
    if (!config.stageProduction && !initialTimeline && !backdropBlob) return;
    if (config.backdropUrl && !backdropBlob) return;

    const prodKey = `${src}::${Boolean(backdropBlob)}::${initialCameraOptionId ?? ''}::${reloadNonce}`;
    if (sentProdKeyRef.current === prodKey) return;
    sentProdKeyRef.current = prodKey;

    postCommand({
      type: 'set-production',
      stageSpec: config.stageProduction ?? null,
      backdrop: backdropBlob ?? null,
      cameraTimeline: initialTimeline,
      resetClock: true,
    });
  }, [
    isReady,
    src,
    reloadNonce,
    config.stageProduction,
    config.cameraTimeline,
    config.backdropUrl,
    cameraOptions,
    initialCameraOptionId,
    backdropBlob,
    postCommand,
  ]);

  // Auto-play extracted VRMA motion once avatar is ready
  useEffect(() => {
    if (!isReady || avatarStatus !== 'ready' || !vrmaBlob) return;
    const vrmaKey = `${src}::${config.vrmaUrl}::${reloadNonce}`;
    if (sentVrmaKeyRef.current === vrmaKey) return;
    sentVrmaKeyRef.current = vrmaKey;

    setIsDancing(true);
    postCommand({
      type: 'play-vrma',
      motion: vrmaBlob,
      loop: true,
      ...(audioBlob ? { audio: audioBlob } : {}),
    });
  }, [isReady, avatarStatus, vrmaBlob, audioBlob, src, config.vrmaUrl, reloadNonce, postCommand]);

  useEffect(() => {
    if (!isReady || avatarStatus !== 'ready' || autoPlayedRef.current) return;
    if (!config.initialAction || config.vrmaUrl) return;

    autoPlayedRef.current = true;
    if (config.initialAction === 'dance') {
      postCommand({ type: 'play-dance', loop: false });
    } else if (config.initialAction === 'dance-loop') {
      postCommand({ type: 'play-dance', loop: true });
    } else if (config.initialAction === 'speech') {
      postCommand({
        type: 'play-speech-motion',
        durationMs: 4000,
        plan: [
          {
            start: 0.05,
            end: 0.45,
            look: 'camera',
            hand: { side: 'right', target: 'camera', reach: 0.7 },
          },
          { start: 0.55, end: 0.9, look: 'camera', hand: null },
        ],
      });
    }
  }, [isReady, avatarStatus, config.initialAction, config.vrmaUrl, postCommand]);

  const handlePersonaChange = (personaId: HoloboxPersonaId) => {
    setActivePersona(personaId);
    setActiveTheme(personaId);
    setAvatarStatus('loading');
    postCommand({
      type: 'set-persona',
      personaId,
      syncStageTheme: true,
    });
  };

  const handleStageThemeChange = (themeId: HoloboxPersonaId) => {
    setActiveTheme(themeId);
    postCommand({
      type: 'set-stage',
      theme: themeId,
    });
  };

  const handleCameraOptionSelect = (optionId: string) => {
    if (!cameraOptions) return;
    const matched = cameraOptions.find((o) => o.id === optionId);
    if (!matched) return;
    setActiveCamOptionId(matched.id);
    postCommand({ type: 'set-camera-timeline', timeline: matched.timeline });
  };

  const handleCameraSelect = (cam: 'timeline' | HoloboxCameraPresetId | 'default') => {
    setActiveCam(cam);
    if (cam === 'default') {
      postCommand({ type: 'set-camera-timeline', timeline: null });
    } else if (cam === 'timeline') {
      if (config.cameraTimeline) {
        postCommand({ type: 'set-camera-timeline', timeline: config.cameraTimeline });
      } else {
        postCommand({ type: 'set-camera-preset', preset: 'auto-showcase', duration: 20 });
      }
    } else {
      postCommand({ type: 'set-camera-preset', preset: cam, transition: 'smooth', duration: 8 });
    }
  };

  const handleToggleProductionFx = () => {
    const next = !productionEnabled;
    setProductionEnabled(next);
    if (next) {
      postCommand({
        type: 'set-production',
        stageSpec: config.stageProduction ?? null,
        backdrop: backdropBlob ?? null,
        resetClock: true,
      });
    } else {
      postCommand({
        type: 'set-production',
        stageSpec: null,
        backdrop: null,
        resetClock: false,
      });
    }
  };

  const handleRetryVrm = () => {
    setAvatarStatus('loading');
    setVrmError(null);
    setReloadNonce((n) => n + 1);
  };

  const handleToggleOverlay = () => {
    const next = !overlayOn;
    setOverlayOn(next);
    postCommand({
      type: 'set-overlay',
      visible: next,
      phase: next ? 'speaking' : 'waiting',
      chat: config.sampleChat,
    });
  };

  const handlePlayDanceOrVrma = () => {
    setIsDancing(true);
    if (vrmaBlob) {
      postCommand({
        type: 'play-vrma',
        motion: vrmaBlob,
        loop: true,
        ...(audioBlob ? { audio: audioBlob } : {}),
      });
    } else {
      postCommand({ type: 'play-dance', loop: false });
    }
  };

  const handlePlaySpeechMotion = () => {
    postCommand({
      type: 'play-speech-motion',
      durationMs: 3800,
      plan: [
        {
          start: 0.05,
          end: 0.45,
          look: 'camera',
          hand: { side: 'right', target: 'camera', reach: 0.7 },
        },
        { start: 0.55, end: 0.9, look: 'camera', hand: null },
      ],
    });
  };

  const handleStop = () => {
    setIsDancing(false);
    postCommand({ type: 'stop' });
  };

  const handleSuperChat = () => {
    const sample = config.sampleChat.find((m) => m.amountKrw) ?? {
      displayName: '별빛라떼',
      amountKrw: 10000,
    };
    postCommand({
      type: 'trigger-super-chat',
      alert: {
        displayName: sample.displayName,
        amountKrw: sample.amountKrw ?? 10000,
      },
      playSound: false,
    });
  };

  const handleSpinRoulette = () => {
    postCommand({ type: 'spin-roulette' });
  };

  const switcherPersonas =
    !isCustomVrm && variant === 'detail'
      ? ALL_PERSONAS
      : !isCustomVrm && config.personas.length > 1
        ? config.personas
        : [];

  const loadingText = isCustomVrm
    ? vrmDownloadState === 'downloading'
      ? 'VRM 아바타 다운로드 중...'
      : 'Holobox 무대에 VRM 올리는 중...'
    : 'Holobox 무대 불러오는 중...';

  return (
    <div className="rounded-lg overflow-hidden border border-line bg-ink shadow-xs">
      <div className="relative aspect-[16/9] w-full bg-ink">
        <iframe
          ref={iframeRef}
          src={src}
          onLoad={() => {
            if (!isReady) {
              postCommand({ type: 'get-state' });
            }
          }}
          title={
            isCustomVrm
              ? `Holobox 무대 (${config.customAvatarName || 'VRM 아바타'})`
              : `Holobox 무대 (${HOLOBOX_PERSONA_LABELS[activePersona]})`
          }
          loading="lazy"
          allow="autoplay"
          className={`w-full h-full border-0 block ${disablePointerEvents ? 'pointer-events-none' : ''}`}
        />

        {avatarStatus === 'loading' && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-charcoal/80 text-soft text-[11px] font-medium backdrop-blur-xs">
            <Loader2 className="w-3 h-3 animate-spin" />
            {loadingText}
          </div>
        )}

        {avatarStatus === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/80 px-4 text-center backdrop-blur-xs">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-clay-line">
              <AlertCircle className="w-4 h-4" />
              <span>{vrmError || '아바타를 불러오지 못했습니다.'}</span>
            </div>
            {(isCustomVrm || hasProduction) && (
              <button
                type="button"
                onClick={handleRetryVrm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gold text-ink text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                다시 불러오기
              </button>
            )}
          </div>
        )}

        {config.previewNote && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-charcoal/80 text-gold text-[11px] font-medium backdrop-blur-xs">
            {config.previewNote}
          </div>
        )}

        <a
          href={externalHref}
          target="_blank"
          rel="noreferrer"
          title="Holobox 임베드 새 탭에서 열기"
          className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-charcoal/75 hover:bg-ink text-line text-[11px] font-medium backdrop-blur-xs transition-colors"
        >
          <span className="hidden sm:inline">Holobox</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="px-3 py-2 bg-charcoal border-t border-charcoal space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {isCustomVrm ? (
              <>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold px-1.5">
                  <Sparkles className="w-3 h-3 text-gold" />
                  {config.customAvatarName || 'VRM 아바타'}
                </span>
                {variant === 'detail' &&
                  ALL_PERSONAS.map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => handleStageThemeChange(tid)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        activeTheme === tid
                          ? 'bg-gold text-ink font-semibold'
                          : 'bg-charcoal text-muted hover:bg-cream hover:text-paper'
                      }`}
                    >
                      {STAGE_THEME_LABELS[tid]}
                    </button>
                  ))}
              </>
            ) : switcherPersonas.length > 0 ? (
              switcherPersonas.map((pid) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => handlePersonaChange(pid)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    activePersona === pid
                      ? 'bg-gold text-ink'
                      : 'bg-charcoal text-muted hover:bg-cream hover:text-paper'
                  }`}
                >
                  {HOLOBOX_PERSONA_LABELS[pid]}
                </button>
              ))
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-line px-1.5">
                <Sparkles className="w-3 h-3 text-gold" />
                {HOLOBOX_PERSONA_LABELS[activePersona]} 무대
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => (isDancing ? handleStop() : handlePlayDanceOrVrma())}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                isDancing
                  ? 'bg-clay/20 text-clay-line border border-clay/40 hover:bg-clay/30'
                  : 'bg-charcoal text-line hover:bg-body'
              }`}
            >
              {isDancing ? <Square className="w-3 h-3" /> : <Music className="w-3 h-3" />}
              {isDancing ? '정지' : vrmaBlob ? 'VRMA 춤' : '춤'}
            </button>

            {(config.stageProduction || config.backdropUrl) && (
              <button
                type="button"
                onClick={handleToggleProductionFx}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  productionEnabled
                    ? 'bg-gold/20 text-gold border border-gold/40'
                    : 'bg-charcoal text-line hover:bg-body'
                }`}
              >
                <Wand2 className="w-3 h-3" />
                무대연출
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleOverlay}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                overlayOn
                  ? 'bg-olive/20 text-olive-line border border-olive/40'
                  : 'bg-charcoal text-line hover:bg-body'
              }`}
            >
              <Layers className="w-3 h-3" />
              오버레이
            </button>

            {variant === 'detail' && (
              <>
                <button
                  type="button"
                  onClick={handlePlaySpeechMotion}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-charcoal text-line hover:bg-body text-[11px] font-medium transition-colors"
                >
                  <MessageSquare className="w-3 h-3" />
                  몸짓
                </button>
                <button
                  type="button"
                  onClick={handleSuperChat}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gold/20 text-gold border border-gold/30 hover:bg-gold/30 text-[11px] font-medium transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  슈퍼챗
                </button>
                <button
                  type="button"
                  onClick={handleSpinRoulette}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-charcoal text-line hover:bg-body text-[11px] font-medium transition-colors"
                >
                  <Dices className="w-3 h-3" />
                  룰렛
                </button>
              </>
            )}
          </div>
        </div>

        {(variant === 'detail' || Boolean(config.cameraTimeline) || Boolean(cameraOptions)) && (
          <div className="flex items-center gap-1 flex-wrap pt-1 border-t border-white/10">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted mr-1">
              <Camera className="w-3 h-3 text-gold" />
              카메라
            </span>
            {isNonFullBody && (
              <span
                className="px-1.5 py-0.5 rounded bg-[#ffd60a]/12 text-[#ffd60a] border border-[#ffd60a]/30 text-[10px] font-semibold mr-1"
                title="원본 쇼츠에 전신이 모두 노출되지 않아 하체 리깅 품질 보호를 위해 상반신/클로즈업 각도를 유지합니다"
              >
                {config.bodyFraming === 'bust_up' ? '클로즈업 유지' : '상반신 유지'}
              </span>
            )}
            {cameraOptions ? (
              cameraOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.description}
                  onClick={() => handleCameraOptionSelect(opt.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    activeCamOptionId === opt.id
                      ? 'bg-gold text-ink font-semibold'
                      : 'bg-black/70 text-paper hover:bg-black/85'
                  }`}
                >
                  {opt.label}
                </button>
              ))
            ) : (
              QUICK_CAMERAS.filter(
                (cam) => !isNonFullBody || (cam.id !== 'front-full' && cam.id !== 'low-angle'),
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleCameraSelect(cam.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    activeCam === cam.id
                      ? 'bg-gold text-ink font-semibold'
                      : 'bg-black/70 text-paper hover:bg-black/85'
                  }`}
                >
                  {cam.label}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
