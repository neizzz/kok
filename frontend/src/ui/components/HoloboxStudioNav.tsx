import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Archive, Sparkles, UserPlus, Wifi, WifiOff } from 'lucide-react';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { BackButton } from './BackButton.tsx';

interface HoloboxStudioNavProps {
  assetCount?: number;
}

const HOLOBOX_SUBMENUS = [
  {
    to: '/studio/holobox/persona',
    label: '페르소나 생성',
    icon: UserPlus,
  },
  {
    to: '/studio/holobox/reaction',
    label: '리액션 생성',
    icon: Sparkles,
  },
  {
    to: '/studio/holobox',
    label: '에셋 보관함',
    icon: Archive,
  },
] as const;

export function HoloboxStudioNav({ assetCount }: HoloboxStudioNavProps) {
  const { pathname } = useLocation();
  const { useCases } = useAppServices();

  const { data: status } = useQuery({
    queryKey: ['holobox-status'],
    queryFn: () => useCases.holobox.getStatus(),
    staleTime: 15_000,
    meta: { silentError: true },
  });

  const iconSrc = `${import.meta.env.BASE_URL}icons/projects/holobox.png`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <BackButton to="/studio" label="스튜디오" />
        <div className="flex items-center gap-2 text-xs text-paper/75">
          <img
            src={iconSrc}
            alt="Holobox"
            className="w-5 h-5 rounded-md object-cover ring-1 ring-white/15"
          />
          <span className="font-bold text-paper">Holobox</span>
          {status && (
            <span
              title={`${status.message} (${status.base_url})`}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                status.ok
                  ? 'bg-olive/25 border-olive-line/60 text-olive'
                  : 'bg-[#ffd60a]/12 border-[#ffd60a]/40 text-[#ffe680]'
              }`}
            >
              {status.ok ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {status.ok ? 'API 연결됨' : 'API 미연결'}
            </span>
          )}
        </div>
      </div>

      <nav
        aria-label="Holobox 스튜디오 메뉴"
        className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] p-1"
      >
        {HOLOBOX_SUBMENUS.map((item) => {
          const active = pathname === item.to;
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-gold text-ink shadow-xs'
                  : 'text-paper/75 hover:bg-white/[0.08] hover:text-paper'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.to === '/studio/holobox' && typeof assetCount === 'number' && assetCount > 0 && (
                <span
                  className={`hidden sm:inline-flex px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    active ? 'bg-ink/20 text-paper' : 'bg-white/10 text-paper/70'
                  }`}
                >
                  {assetCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
