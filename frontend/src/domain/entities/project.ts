export interface Project {
  id: string;
  name: string;
  description: string;
  color: string | null;
  created_at: string;
  updated_at: string;
}

export const ALL_PROJECTS_KEY = 'ALL';
export const UNASSIGNED_PROJECT_KEY = '__unassigned__';

export interface ProjectColorOption {
  key: string;
  label: string;
  dotClass: string;
  badgeClass: string;
}

export const PROJECT_COLOR_OPTIONS: readonly ProjectColorOption[] = [
  {
    key: 'indigo',
    label: '인디고',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    key: 'emerald',
    label: '에메랄드',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    key: 'amber',
    label: '앰버',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    key: 'rose',
    label: '로즈',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    key: 'sky',
    label: '스카이',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    key: 'violet',
    label: '바이올렛',
    dotClass: 'bg-violet-500',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  {
    key: 'slate',
    label: '슬레이트',
    dotClass: 'bg-slate-500',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
] as const;

export function getProjectColorOption(color?: string | null): ProjectColorOption {
  const matched = PROJECT_COLOR_OPTIONS.find((opt) => opt.key === color);
  return matched ?? PROJECT_COLOR_OPTIONS[0];
}
