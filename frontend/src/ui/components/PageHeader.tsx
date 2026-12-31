import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, meta, actions }: PageHeaderProps) {
  return (
    <header className="border-b border-white/10 pb-4">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          {eyebrow && (
            <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
              {eyebrow}
            </div>
          )}
          <div className="flex items-baseline gap-2.5 min-w-0 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-paper">
              {title}
            </h1>
            {meta && <span className="text-xs font-medium text-paper/60 whitespace-nowrap">{meta}</span>}
          </div>
        </div>
        {actions && (
          <div className="flex items-center gap-1 shrink-0 max-w-[62%] overflow-x-auto scrollbar-none">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
