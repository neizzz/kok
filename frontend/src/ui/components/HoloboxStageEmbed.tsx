import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dices,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquare,
  Music,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  buildHoloboxEmbedIframeSrc,
  HOLOBOX_PERSONA_LABELS,
  resolveHoloboxEmbedBaseUrl,
  type HoloboxEmbedConfig,
  type HoloboxPersonaId,
} from '../../domain/entities/artifact.ts';

interface HoloboxStageEmbedProps {
  config: HoloboxEmbedConfig;
  variant?: 'card' | 'detail';
  disablePointerEvents?: boolean;
}

const ALL_PERSONAS: HoloboxPersonaId[] = ['vivi', 'ttori', 'bongpro'];

export function HoloboxStageEmbed({
  config,
  variant = 'card',
  disablePointerEvents = false,
}: HoloboxStageEmbedProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const autoPlayedRef = useRef(false);

  const [isReady, setIsReady] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [activePersona, setActivePersona] = useState<HoloboxPersonaId>(config.persona);
  const [overlayOn, setOverlayOn] = useState<boolean>(config.overlay);
  const [isDancing, setIsDancing] = useState(false);

  const { src, targetOrigin } = useMemo(() => {
    const viewerHostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const viewerProtocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';
    const configuredBaseUrl =
      (import.meta.env.VITE_HOLOBOX_EMBED_URL as string | undefined)?.trim() || undefined;

    const baseUrl = resolveHoloboxEmbedBaseUrl({
      explicitUrl: config.embedUrl,
      viewerHostname,
      viewerProtocol,
      configuredBaseUrl,
    });
    return buildHoloboxEmbedIframeSrc(config, baseUrl);
  }, [config]);

  useEffect(() => {
    setIsReady(false);
    setAvatarStatus('loading');
    setActivePersona(config.persona);
    setOverlayOn(config.overlay);
    setIsDancing(false);
    autoPlayedRef.current = false;
  }, [src, config.persona, config.overlay]);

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
        if (type === 'ready') {
          setIsReady(true);
        }
        if (state && typeof state.avatarStatus === 'string') {
          if (
            state.avatarStatus === 'loading' ||
            state.avatarStatus === 'ready' ||
            state.avatarStatus === 'error'
          ) {
            setAvatarStatus(state.avatarStatus);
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
      } else if (type === 'gesture-started') {
        setIsDancing(true);
      } else if (type === 'gesture-finished') {
        setIsDancing(false);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [targetOrigin]);

  useEffect(() => {
    if (!isReady || avatarStatus !== 'ready' || autoPlayedRef.current) return;
    if (!config.initialAction) return;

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
  }, [isReady, avatarStatus, config.initialAction, postCommand]);

  const handlePersonaChange = (personaId: HoloboxPersonaId) => {
    setActivePersona(personaId);
    setAvatarStatus('loading');
    postCommand({
      type: 'set-persona',
      personaId,
      syncStageTheme: true,
    });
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

  const handlePlayDance = (loop: boolean) => {
    setIsDancing(true);
    postCommand({ type: 'play-dance', loop });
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
    variant === 'detail'
      ? ALL_PERSONAS
      : config.personas.length > 1
        ? config.personas
        : [];

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-xs">
      <div className="relative aspect-[16/9] w-full bg-slate-950">
        <iframe
          ref={iframeRef}
          src={src}
          title={`Holobox 무대 (${HOLOBOX_PERSONA_LABELS[activePersona]})`}
          loading="lazy"
          allow="autoplay"
          className={`w-full h-full border-0 block ${disablePointerEvents ? 'pointer-events-none' : ''}`}
        />

        {avatarStatus === 'loading' && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 text-slate-100 text-[11px] font-medium backdrop-blur-xs">
            <Loader2 className="w-3 h-3 animate-spin" />
            Holobox 무대 불러오는 중...
          </div>
        )}

        {config.previewNote && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-slate-900/80 text-amber-200 text-[11px] font-medium backdrop-blur-xs">
            {config.previewNote}
          </div>
        )}

        <a
          href={src}
          target="_blank"
          rel="noreferrer"
          title="Holobox 임베드 새 탭에서 열기"
          className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/75 hover:bg-slate-900 text-slate-200 text-[11px] font-medium backdrop-blur-xs transition-colors"
        >
          <span className="hidden sm:inline">Holobox</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="px-3 py-2 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          {switcherPersonas.length > 0 ? (
            switcherPersonas.map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => handlePersonaChange(pid)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  activePersona === pid
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {HOLOBOX_PERSONA_LABELS[pid]}
              </button>
            ))
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-200 px-1.5">
              <Sparkles className="w-3 h-3 text-indigo-400" />
              {HOLOBOX_PERSONA_LABELS[activePersona]} 무대
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => (isDancing ? handleStop() : handlePlayDance(false))}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
              isDancing
                ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {isDancing ? <Square className="w-3 h-3" /> : <Music className="w-3 h-3" />}
            {isDancing ? '정지' : '춤'}
          </button>

          <button
            type="button"
            onClick={handleToggleOverlay}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
              overlayOn
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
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
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 text-[11px] font-medium transition-colors"
              >
                <MessageSquare className="w-3 h-3" />
                몸짓
              </button>
              <button
                type="button"
                onClick={handleSuperChat}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/20 text-amber-200 border border-amber-500/30 hover:bg-amber-500/30 text-[11px] font-medium transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                슈퍼챗
              </button>
              <button
                type="button"
                onClick={handleSpinRoulette}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 text-[11px] font-medium transition-colors"
              >
                <Dices className="w-3 h-3" />
                룰렛
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
