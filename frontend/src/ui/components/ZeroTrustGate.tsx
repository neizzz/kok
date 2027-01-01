import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, KeyRound, Loader2, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { suggestDeviceName } from '../../domain/entities/auth.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

export function ZeroTrustGate({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { useCases } = useAppServices();

  const [pairingCode, setPairingCode] = useState('');
  const [deviceName, setDeviceName] = useState(() =>
    typeof navigator !== 'undefined' ? suggestDeviceName(navigator.userAgent) : '내 기기',
  );
  const [hasLocalKey, setHasLocalKey] = useState(false);
  const [isAutoVerifying, setIsAutoVerifying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const autoTriedRef = useRef(false);

  const isKeySupported = useCases.auth.isDeviceKeySupported();

  const {
    data: authStatus,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['auth-status'],
    queryFn: () => useCases.auth.getStatus(),
    staleTime: 10_000,
    retry: 1,
    meta: { silentError: true },
  });

  useEffect(() => {
    if (!authStatus || authStatus.authenticated) {
      autoTriedRef.current = false;
      return;
    }

    let cancelled = false;
    void (async () => {
      const stored = await useCases.auth.hasStoredDeviceKey();
      if (cancelled) return;
      setHasLocalKey(stored);

      if (stored && !autoTriedRef.current) {
        autoTriedRef.current = true;
        setIsAutoVerifying(true);
        try {
          const verified = await useCases.auth.verifyStoredDevice({ silent: true });
          if (!cancelled && verified) {
            await qc.invalidateQueries({ queryKey: ['auth-status'] });
          } else if (!cancelled) {
            const stillStored = await useCases.auth.hasStoredDeviceKey();
            setHasLocalKey(stillStored);
          }
        } catch {
          // Allow manual retry or new registration
        } finally {
          if (!cancelled) setIsAutoVerifying(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authStatus, qc, useCases.auth]);

  const registerMut = useMutation({
    mutationFn: () =>
      useCases.auth.registerCurrentDevice({
        pairingCode,
        deviceName,
      }),
    onSuccess: async () => {
      setFormError(null);
      setPairingCode('');
      await qc.invalidateQueries({ queryKey: ['auth-status'] });
      await qc.invalidateQueries();
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const verifyMut = useMutation({
    mutationFn: () => useCases.auth.verifyStoredDevice({ silent: false }),
    onSuccess: async (verified) => {
      if (verified) {
        setFormError(null);
        await qc.invalidateQueries({ queryKey: ['auth-status'] });
        await qc.invalidateQueries();
      } else {
        setHasLocalKey(false);
      }
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  if (isLoading || isAutoVerifying) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#05060d] px-4">
        <div className="flex flex-col items-center gap-3 text-sm text-paper/70">
          <Loader2 className="w-6 h-6 animate-spin text-gold" />
          <span>{isAutoVerifying ? '등록된 기기 키로 인증하는 중...' : '보안 상태를 확인하는 중...'}</span>
        </div>
      </div>
    );
  }

  if (isError || !authStatus) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#05060d] px-4">
        <div className="w-full max-w-sm rounded-[10px] border border-line bg-charcoal p-6 text-center space-y-4 shadow-xl shadow-black/30">
          <AlertTriangle className="w-8 h-8 text-gold-deep mx-auto" />
          <div className="space-y-1">
            <h1 className="text-base font-bold text-paper">인증 서버에 연결할 수 없습니다</h1>
            <p className="text-xs text-muted">네트워크 연결을 확인한 뒤 다시 시도해주세요.</p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="w-full py-2.5 px-4 rounded-lg bg-cream hover:bg-soft border border-line-soft text-paper text-xs font-semibold transition-colors"
          >
            다시 시도
          </button>
        </div>
      </div>
    );
  }

  if (authStatus.authenticated) {
    return <>{children}</>;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!pairingCode.trim()) {
      setFormError('1회용 등록 코드를 입력해주세요.');
      return;
    }
    if (!deviceName.trim()) {
      setFormError('기기 이름을 입력해주세요.');
      return;
    }
    registerMut.mutate();
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#05060d] px-4 py-8 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm rounded-[10px] border border-line bg-charcoal p-6 shadow-xl shadow-black/30 space-y-5">
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-deep">
            <span className="w-5 h-px bg-gold" />
            KOK · Secure Access
            <span className="w-5 h-px bg-gold" />
          </div>
          <div className="w-12 h-12 rounded-[10px] bg-gold/10 border border-gold/40 text-gold flex items-center justify-center mx-auto shadow-[0_0_16px_rgba(0,229,255,0.25)]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold tracking-tight text-paper">Zero Trust 인증</h1>
            <p className="text-xs text-muted leading-relaxed">
              허용된 특정 기기에서만 접속할 수 있습니다.
            </p>
          </div>
        </div>

        {!isKeySupported && (
          <div className="rounded-lg border border-gold-line bg-gold-tint p-3 text-xs text-gold-deep flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-gold-deep" />
            <p className="leading-relaxed">
              기기 전용 암호화 키를 생성하려면 <strong>HTTPS</strong> 또는 <strong>localhost</strong>로 접속해야 합니다.
            </p>
          </div>
        )}

        {hasLocalKey && (
          <div className="rounded-lg border border-gold-line bg-gold-tint/70 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-paper">
              <KeyRound className="w-4 h-4 text-gold-deep shrink-0" />
              이 기기에 저장된 인증 키가 있습니다
            </div>
            <button
              type="button"
              disabled={verifyMut.isPending}
              onClick={() => verifyMut.mutate()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-gold hover:bg-gold-line-strong disabled:opacity-50 text-paper text-xs font-semibold transition-colors"
            >
              {verifyMut.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              이 기기 키로 바로 인증
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label
              htmlFor="zt-pairing-code"
              className="block text-xs font-semibold text-body"
            >
              1회용 기기 등록 코드
            </label>
            <input
              id="zt-pairing-code"
              type="text"
              value={pairingCode}
              onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX"
              autoComplete="one-time-code"
              disabled={!isKeySupported || registerMut.isPending}
              className="w-full rounded-lg border border-line-soft bg-cream px-3.5 py-2.5 text-sm font-mono tracking-wider text-paper uppercase placeholder:text-faint focus:bg-charcoal focus:border-gold focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="zt-device-name"
              className="block text-xs font-semibold text-body"
            >
              기기 이름
            </label>
            <div className="relative">
              <Smartphone className="w-4 h-4 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="zt-device-name"
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                maxLength={80}
                placeholder="예: 내 갤럭시 S24"
                disabled={!isKeySupported || registerMut.isPending}
                className="w-full rounded-lg border border-line-soft bg-cream pl-9 pr-3.5 py-2.5 text-sm text-paper placeholder:text-faint focus:bg-charcoal focus:border-gold focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>

          {formError && (
            <div className="rounded-lg border border-clay-line bg-clay-tint px-3 py-2 text-xs text-clay">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={!isKeySupported || registerMut.isPending}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-gold hover:bg-gold-line-strong disabled:opacity-40 text-paper text-sm font-semibold shadow-[0_0_18px_rgba(0,229,255,0.3)] transition-colors"
          >
            {registerMut.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            이 기기 등록 및 접속
          </button>
        </form>

        <p className="text-[11px] text-faint leading-relaxed text-center">
          {authStatus.bootstrap_available
            ? '등록된 기기가 아직 없습니다. 서버 .env의 부트스트랩 코드 또는 로컬 PC 설정 탭에서 발급한 등록 코드를 입력하세요.'
            : '이미 등록된 기기나 로컬 PC(localhost)의 설정 → Zero Trust 기기 관리에서 1회용 등록 코드를 발급받을 수 있습니다.'}
        </p>
      </div>
    </div>
  );
}
