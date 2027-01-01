import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';

export interface BottomNavFilterEntry {
  key: string;
  label: string;
  count?: number;
}

interface BottomNavFilterMenuProps {
  /** 스크린리더용 라벨 (예: '저장함 상태 필터') */
  label: string;
  /** 헤더 문구. 생략하면 상태 라벨만 노출한다. */
  heading?: string;
  entries: readonly BottomNavFilterEntry[];
  selectedKey: string;
  onSelect: (key: string) => void;
  onClose: () => void;
}

/**
 * 하단 메뉴 아이템 바로 위에 뜨는 자체 구현 필터 메뉴.
 *
 * - 붙는 위치: 부모(메뉴 아이템 셀)가 `relative` 여야 하고, 패널은 `bottom-full` 로 위쪽에 자리한다.
 *   nav 는 클리핑하지 않는 폭이라 좁은 셀에서 시작해도 자연스럽게 화면 가운데로 올라탄다.
 * - 닫기: 패널 밖 클릭(손 뗄 때) 또는 Escape. 셀을 다시 눌러도 레이어가 클릭을 가로채 토글처럼 닫힌다.
 *   pointerdown 으로 닫으면 손 뗄 때 합성되는 click 이 배경 아래 메뉴 버튼으로 새어 나가
 *   닫히는 즉시 다시 열리게 되므로 반드시 click 을 쓴다.
 * - 선택은 라우터 링크가 아니라 버튼: 링크 클릭과 섞이지 않도록 형제 요소로 렌더링한다.
 */
export function BottomNavFilterMenu({
  label,
  heading,
  entries,
  selectedKey,
  onSelect,
  onClose,
}: BottomNavFilterMenuProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

      const buttons = Array.from(
        panelRef.current?.querySelectorAll<HTMLButtonElement>('button[data-entry]') ?? [],
      );
      if (buttons.length === 0) return;
      const current = buttons.findIndex((btn) => btn === document.activeElement);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = current === -1 ? 0 : (current + step + buttons.length) % buttons.length;
      event.preventDefault();
      buttons[next]?.focus();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />

      <div className="absolute bottom-full left-1/2 z-50 mb-2 w-44 -translate-x-1/2">
        <div className="nav-filter-menu-in relative">
          <div
            ref={panelRef}
            role="menu"
            aria-label={label}
            className="overflow-hidden rounded-[14px] border border-white/12 bg-[#2b2314] shadow-[0_18px_38px_-14px_rgba(0,0,0,0.9)]"
          >
            {heading && (
              <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/45">
                {heading}
              </div>
            )}
            <ul className="pb-1">
              {entries.map((entry) => {
                const selected = entry.key === selectedKey;
                return (
                  <li key={entry.key}>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      data-entry={entry.key}
                      ref={selected ? selectedRef : undefined}
                      onClick={() => onSelect(entry.key)}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'bg-white/[0.08] text-gold'
                          : 'text-paper/75 hover:bg-white/[0.05] hover:text-paper'
                      }`}
                    >
                      <span className="w-3.5 shrink-0">
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{entry.label}</span>
                      {entry.count !== undefined && (
                        <span className="shrink-0 font-mono text-[11px] text-paper/45">
                          {entry.count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* 메뉴가 어느 아이템을 누렀는지 가리키는 꼬리 */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-full -mt-[7px] h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-[2px] border-b border-r border-white/12 bg-[#2b2314]"
          />
        </div>
      </div>
    </>
  );
}
