import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FolderKanban, Loader2 } from 'lucide-react';
import { buildStudioProjectDirectory } from '../../domain/entities/asset.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

export function StudioHubPage() {
  const { useCases } = useAppServices();

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ['assets'],
    queryFn: () => useCases.assets.listAssets(),
    staleTime: 5000,
  });

  const directory = useMemo(() => buildStudioProjectDirectory(assets), [assets]);

  return (
    <div className="max-w-xl mx-auto pt-3">
      {isLoading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-paper/55">
          <Loader2 className="w-4 h-4 animate-spin text-gold" />
          불러오는 중...
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:gap-6">
          {directory.map((proj) => {
            const iconSrc = proj.iconPath
              ? `${import.meta.env.BASE_URL}${proj.iconPath}`
              : null;

            return (
              <Link
                key={proj.key}
                to={`/studio/${encodeURIComponent(proj.key)}`}
                className="group flex flex-col items-center gap-2.5 focus:outline-none"
              >
                <div className="relative w-full aspect-square rounded-[28px] overflow-hidden bg-white/[0.06] ring-1 ring-white/15 group-hover:ring-gold/70 shadow-xl shadow-black/45 transition-all duration-150 group-hover:scale-[1.02] group-active:scale-[0.98]">
                  {iconSrc ? (
                    <img
                      src={iconSrc}
                      alt={proj.name}
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#28231a] to-[#191610] text-paper/75">
                      <FolderKanban className="w-1/3 h-1/3" />
                    </div>
                  )}

                  {proj.totalCount > 0 && (
                    <span className="absolute top-3 right-3 min-w-[24px] h-6 px-2 rounded-full bg-ink/85 border border-white/15 text-xs font-bold text-gold flex items-center justify-center backdrop-blur-xs">
                      {proj.totalCount > 99 ? '99+' : proj.totalCount}
                    </span>
                  )}
                </div>

                <span className="w-full text-center text-sm sm:text-base font-bold text-paper/90 group-hover:text-gold truncate transition-colors">
                  {proj.name}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
