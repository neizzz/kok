import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useAppServices } from '../app/AppServicesContext.tsx';

/** '복사했습니다' 표시가 유지되는 시간. */
const COPIED_FEEDBACK_MS = 1_500;

interface CopyChipProps {
  /** 클립보드에 들어갈 값 */
  value: string;
  /** 값의 이름. 칩 옆 설명과 복사 안내 문구에 쓰인다. */
  name: string;
  /** 칩에 보여줄 값. 짧게 축약해도 복사되는 것은 value 그대로다. */
  label?: string;
}

/**
 * 값 하나를 한 번 눌러 클립보드로 복사하는 칩.
 * 클립보드 API를 쓸 수 없는 환경(비 HTTPS 등)에서는 설정 화면의 등록 코드와 같이 직접 복사를 안내한다.
 */
export function CopyChip({ value, name, label }: CopyChipProps) {
  const { notifier } = useAppServices();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      notifier.info(`${name} 클립보드에 복사했습니다.`);
    } catch {
      notifier.info('복사할 수 없습니다. 값을 직접 선택해 복사해주세요.');
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      title={value}
      aria-label={`${name} 복사`}
      className="inline-flex min-w-0 max-w-[13rem] items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/10 bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-mono text-paper/65 hover:text-paper transition-colors"
    >
      {copied ? (
        <Check className="w-3 h-3 shrink-0 text-gold" />
      ) : (
        <Copy className="w-3 h-3 shrink-0" />
      )}
      <span className="truncate">{label ?? value}</span>
    </button>
  );
}
