import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  GitBranch,
  Play,
  Search,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { formatRelativeTime, formatSavedDateLabel } from '../../domain/entities/artifact.ts';
import {
  buildCategoryTabs,
  enrichJobsForList,
  filterAndSortJobs,
  type JobStatus,
} from '../../domain/entities/job.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { JobStatusBadge } from '../components/StatusBadge.tsx';

const STATUS_OPTIONS: Array<{ key: '' | JobStatus; label: string }> = [
  { key: '', label: '전체' },
  { key: 'completed', label: '저장됨' },
  { key: 'waiting_review', label: '검토 대기' },
  { key: 'running', label: '실행 중' },
  { key: 'discarded', label: '폐기됨' },
  { key: 'failed', label: '실패' },
];

export function SavedPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { useCases, clock } = useAppServices();
  const [searchParams, setSearchParams] = useSearchParams();

  const viewMode = searchParams.get('view') === 'all' ? 'all' : 'saved';
  const statusParam = (searchParams.get('status') ?? '') as '' | JobStatus;

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const activeStatusFilter: '' | JobStatus = viewMode === 'saved' ? 'completed' : statusParam;

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['jobs', activeStatusFilter || 'all'],
    queryFn: () =>
      useCases.jobs.listJobs(activeStatusFilter ? { status: activeStatusFilter } : undefined),
    refetchInterval: 5000,
  });

  const batchDiscardMut = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) {
        await useCases.jobs.discardJob(id);
      }
    },
    onSuccess: () => {
      setSelectedIds([]);
      setSelectMode(false);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
    },
  });

  const enrichedJobs = useMemo(() => enrichJobsForList(jobs, 2), [jobs]);
  const categoryTabs = useMemo(() => buildCategoryTabs(enrichedJobs), [enrichedJobs]);

  const effectiveCategory = categoryTabs.some((t) => t.key === selectedCategory)
    ? selectedCategory
    : 'ALL';

  const filteredJobs = useMemo(
    () =>
      filterAndSortJobs({
        items: enrichedJobs,
        category: effectiveCategory,
        searchQuery,
        sortOrder,
      }),
    [enrichedJobs, effectiveCategory, searchQuery, sortOrder],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const now = clock.now();

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) setSelectedIds([]);
      return !prev;
    });
  };

  const handleToggleAll = () => {
    if (selectedIds.length === filteredJobs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredJobs.map((item) => item.job.id));
    }
  };

  const switchViewMode = (mode: 'saved' | 'all') => {
    setSelectedCategory('ALL');
    setSelectedIds([]);
    if (mode === 'saved') {
      setSearchParams({});
    } else {
      setSearchParams({ view: 'all' });
    }
  };

  const setAllViewStatus = (status: '' | JobStatus) => {
    const next = new URLSearchParams({ view: 'all' });
    if (status) next.set('status', status);
    setSearchParams(next);
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-200/70 transition-colors"
          aria-label="피드로 돌아가기"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
            {viewMode === 'saved' ? '저장함' : '전체 컨텐츠 기록'}
          </h1>
          <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2 rounded-full bg-slate-900 text-white text-xs font-bold">
            {filteredJobs.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              if (searchOpen) setSearchQuery('');
            }}
            className={`p-2 rounded-lg transition-colors ${
              searchOpen
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
            aria-label="검색"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleSelectMode}
            className={`p-2 rounded-lg transition-colors ${
              selectMode
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
            aria-label="선택 모드"
          >
            <SquarePen className="w-4 h-4" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="제목, 카테고리, 요약 내용 검색..."
            autoFocus
            className="w-full pl-9 pr-9 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              aria-label="검색어 지우기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => switchViewMode('saved')}
          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
            viewMode === 'saved'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          저장됨
        </button>
        <button
          type="button"
          onClick={() => switchViewMode('all')}
          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
            viewMode === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          전체 상태
        </button>
      </div>

      {viewMode === 'all' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.key || 'all'}
              type="button"
              onClick={() => setAllViewStatus(opt.key)}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                statusParam === opt.key
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categoryTabs.map((tab) => {
          const active = effectiveCategory === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedCategory(tab.key)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 pt-0.5">
        <button
          type="button"
          onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
        >
          <span>{sortOrder === 'desc' ? '최근 저장된 순' : '오래된 순'}</span>
          {sortOrder === 'desc' ? (
            <ArrowDown className="w-3.5 h-3.5" />
          ) : (
            <ArrowUp className="w-3.5 h-3.5" />
          )}
        </button>

        <div className="flex items-center gap-3">
          {selectMode && selectedIds.length > 0 && (
            <button
              type="button"
              disabled={batchDiscardMut.isPending}
              onClick={() => {
                if (window.confirm(`선택한 ${selectedIds.length}건을 버리시겠습니까?`)) {
                  batchDiscardMut.mutate(selectedIds);
                }
              }}
              className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              선택 버리기 ({selectedIds.length})
            </button>
          )}
          {selectMode && filteredJobs.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAll}
              className="font-medium text-indigo-600 hover:underline"
            >
              {selectedIds.length === filteredJobs.length ? '선택 해제' : '전체 선택'} (
              {selectedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={toggleSelectMode}
            className="font-medium text-slate-600 hover:text-slate-900"
          >
            {selectMode ? '완료' : '선택'}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">목록을 불러오는 중...</div>
      ) : filteredJobs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <Bookmark className="w-7 h-7 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">
            {searchQuery
              ? '검색 결과가 없습니다.'
              : viewMode === 'saved'
                ? '저장된 컨텐츠가 아직 없습니다.'
                : '표시할 컨텐츠가 없습니다.'}
          </div>
          <p className="text-xs text-slate-500">
            {viewMode === 'saved'
              ? '컨텐츠 피드에서 카드를 오른쪽으로 스와이프하거나 저장하기를 누르면 이곳에 보관됩니다.'
              : 'n8n 워크플로에서 새 컨텐츠가 전달되면 이곳에서 상태를 확인할 수 있습니다.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredJobs.map(({ job, preview }) => {
            const isSelected = selectedSet.has(job.id);
            const dateLabel =
              job.status === 'completed'
                ? formatSavedDateLabel(job.updated_at, now)
                : formatRelativeTime(job.updated_at, now);

            const cardBody = (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {selectMode && (
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold truncate">
                      {preview.category}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">{dateLabel}</span>
                  </div>
                  {job.parent_job_id && (
                    <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">
                      <GitBranch className="w-3 h-3" />
                      후속
                    </span>
                  )}
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-snug line-clamp-2 break-words">
                      {preview.title}
                    </h2>
                    {preview.bullets.length > 0 && (
                      <ul className="space-y-1 text-xs text-slate-600">
                        {preview.bullets.map((line, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="text-slate-400 shrink-0">•</span>
                            <span className="line-clamp-1 break-words">{line}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {job.error_message && (
                      <p className="text-xs text-rose-600 line-clamp-1">{job.error_message}</p>
                    )}
                  </div>

                  {preview.thumbnailUrl && (
                    <img
                      src={preview.thumbnailUrl}
                      alt={preview.title}
                      className="w-20 h-20 sm:w-24 sm:h-20 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                    />
                  )}
                </div>

                <div className="pt-1 flex items-center justify-between gap-2">
                  {job.status === 'completed' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <Bookmark className="w-3.5 h-3.5 fill-current" />
                      저장됨
                    </span>
                  ) : (
                    <JobStatusBadge status={job.status} />
                  )}

                  {job.next_steps.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                      <Play className="w-3 h-3" />
                      다음 단계 {job.next_steps.length}개
                    </span>
                  )}
                </div>
              </div>
            );

            if (selectMode) {
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => toggleSelectId(job.id)}
                  className={`w-full text-left block rounded-2xl border p-4 bg-white transition-colors ${
                    isSelected
                      ? 'border-indigo-500 ring-1 ring-indigo-500/30'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {cardBody}
                </button>
              );
            }

            return (
              <Link
                key={job.id}
                to={`/jobs/${job.id}`}
                className="block rounded-2xl border border-slate-200 hover:border-slate-300 bg-white p-4 shadow-xs transition-colors"
              >
                {cardBody}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
