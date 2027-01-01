import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  ChevronRight,
  FolderKanban,
  Loader2,
  Sparkles,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  buildStudioProjectDirectory,
  listSelectableBackdropAssets,
  listSelectablePromptAssets,
  listSelectableVoiceAssets,
  listSelectableVrmAssets,
} from '../../domain/entities/asset.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

export function StudioHubPage() {
  const { useCases } = useAppServices();

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ['assets'],
    queryFn: () => useCases.assets.listAssets(),
    staleTime: 5000,
  });

  const { data: holoboxStatus } = useQuery({
    queryKey: ['holobox-status'],
    queryFn: () => useCases.holobox.getStatus(),
    staleTime: 15_000,
    meta: { silentError: true },
  });

  const directory = useMemo(() => buildStudioProjectDirectory(assets), [assets]);
  const holoboxAssets = useMemo(
    () => assets.filter((a) => (a.project_key || 'holobox') === 'holobox'),
    [assets],
  );
  const otherProjects = useMemo(
    () => directory.filter((p) => p.key !== 'holobox'),
    [directory],
  );

  const vrmCount = useMemo(() => listSelectableVrmAssets(holoboxAssets).length, [holoboxAssets]);
  const voiceCount = useMemo(() => listSelectableVoiceAssets(holoboxAssets).length, [holoboxAssets]);
  const promptCount = useMemo(() => listSelectablePromptAssets(holoboxAssets).length, [holoboxAssets]);
  const rigCount = useMemo(
    () => holoboxAssets.filter((a) => a.kind === 'shorts_rig' && a.data.rig?.vrma).length,
    [holoboxAssets],
  );
  const backdropCount = useMemo(
    () => listSelectableBackdropAssets(holoboxAssets).length,
    [holoboxAssets],
  );
  const cameraCount = useMemo(
    () => holoboxAssets.filter((a) => a.kind === 'camera_direction').length,
    [holoboxAssets],
  );

  const holoboxIconSrc = `${import.meta.env.BASE_URL}icons/projects/holobox.png`;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {isLoading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-paper/55">
          <Loader2 className="w-4 h-4 animate-spin text-gold" />
          불러오는 중...
        </div>
      ) : (
        <>
          {/* Holobox Studio Group */}
          <section className="rounded-2xl border border-gold/30 bg-gradient-to-br from-[#0c1a2a] via-[#0a1322] to-[#05090f] overflow-hidden shadow-xl shadow-black/35">
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={holoboxIconSrc}
                  alt="Holobox"
                  className="w-11 h-11 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-paper truncate">Holobox</h2>
                    <span className="px-1.5 py-0.5 rounded bg-gold/15 border border-gold/30 text-[10px] font-bold text-gold">
                      그룹
                    </span>
                  </div>
                  <p className="text-[11px] text-paper/60 truncate mt-0.5">
                    페르소나 프로필 · 리액션 조합을 Holobox에 직접 반영
                  </p>
                </div>
              </div>

              {holoboxStatus && (
                <span
                  title={`${holoboxStatus.message} (${holoboxStatus.base_url})`}
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                    holoboxStatus.ok
                      ? 'bg-olive/25 border-olive-line/60 text-olive'
                      : 'bg-[#ffd60a]/12 border-[#ffd60a]/35 text-[#ffe680]'
                  }`}
                >
                  {holoboxStatus.ok ? (
                    <Wifi className="w-3 h-3" />
                  ) : (
                    <WifiOff className="w-3 h-3" />
                  )}
                  {holoboxStatus.ok ? '연결됨' : 'API 대기'}
                </span>
              )}
            </div>

            <div className="divide-y divide-white/10">
              {/* Submenu 1: 페르소나 생성 */}
              <Link
                to="/studio/holobox/persona"
                className="group flex items-center gap-3.5 px-4 py-4 hover:bg-white/[0.05] transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-gold/15 border border-gold/35 text-gold flex items-center justify-center shrink-0 group-hover:bg-gold group-hover:text-ink transition-colors">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-bold text-paper group-hover:text-gold transition-colors">
                    페르소나 생성
                  </div>
                  <p className="text-xs text-paper/60 leading-snug">
                    저장된 목소리 · VRM · 프롬프트를 선택해 Holobox 프로필에 즉시 적용
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px]">
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-paper/75">
                      목소리 {voiceCount}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-paper/75">
                      VRM {vrmCount}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-paper/75">
                      프롬프트 {promptCount}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-paper/40 group-hover:text-gold shrink-0 transition-colors" />
              </Link>

              {/* Submenu 2: 리액션 생성 */}
              <Link
                to="/studio/holobox/reaction"
                className="group flex items-center gap-3.5 px-4 py-4 hover:bg-white/[0.05] transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-teal/25 border border-teal-line/45 text-teal flex items-center justify-center shrink-0 group-hover:bg-teal-line group-hover:text-ink transition-colors">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-bold text-paper group-hover:text-gold transition-colors">
                    리액션 생성
                  </div>
                  <p className="text-xs text-paper/60 leading-snug">
                    페르소나 선택 후 VRMA · 배경 · 카메라 연출 조합을 해당 페르소나에 반영
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px]">
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-paper/75">
                      VRMA {rigCount}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-paper/75">
                      배경 {backdropCount}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.07] text-paper/75">
                      카메라 연출 {cameraCount}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-paper/40 group-hover:text-gold shrink-0 transition-colors" />
              </Link>

              {/* Submenu 3: 에셋 보관함 (existing vault + live lab) */}
              <Link
                to="/studio/holobox"
                className="group flex items-center gap-3.5 px-4 py-3.5 bg-black/20 hover:bg-white/[0.05] transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-white/[0.07] border border-white/15 text-paper/75 flex items-center justify-center shrink-0 group-hover:border-gold/50 group-hover:text-gold transition-colors">
                  <Archive className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-paper/90 group-hover:text-gold transition-colors">
                      에셋 보관함 & 무대 실험
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full bg-gold/15 text-[10px] font-bold text-gold">
                      {holoboxAssets.length}건
                    </span>
                  </div>
                  <p className="text-[11px] text-paper/55 truncate mt-0.5">
                    영구 보관된 에셋 관리 · 프롬프트 등록 · 실시간 3D 무대 테스트
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-paper/40 group-hover:text-gold shrink-0 transition-colors" />
              </Link>
            </div>
          </section>

          {/* Other non-Holobox studio projects */}
          {otherProjects.length > 0 && (
            <section className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper/45 px-1">
                기타 프로젝트
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {otherProjects.map((proj) => (
                  <Link
                    key={proj.key}
                    to={`/studio/${encodeURIComponent(proj.key)}`}
                    className="group flex flex-col items-center gap-2 focus:outline-none"
                  >
                    <div className="relative w-full aspect-square rounded-[24px] overflow-hidden bg-white/[0.06] ring-1 ring-white/15 group-hover:ring-gold/70 shadow-lg shadow-black/40 transition-all duration-150 group-hover:scale-[1.02]">
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#101c2e] to-[#0a111d] text-paper/75">
                        <FolderKanban className="w-1/3 h-1/3" />
                      </div>
                      {proj.totalCount > 0 && (
                        <span className="absolute top-3 right-3 min-w-[24px] h-6 px-2 rounded-full bg-ink/85 border border-white/15 text-xs font-bold text-gold flex items-center justify-center">
                          {proj.totalCount > 99 ? '99+' : proj.totalCount}
                        </span>
                      )}
                    </div>
                    <span className="w-full text-center text-xs sm:text-sm font-bold text-paper/90 group-hover:text-gold truncate transition-colors">
                      {proj.name}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
