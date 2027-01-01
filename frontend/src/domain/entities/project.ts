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
  /** 텍스트 없이 프로젝트 아이콘만 보여줄 때 쓰는 전경색 */
  iconClass: string;
}

export const PROJECT_COLOR_OPTIONS: readonly ProjectColorOption[] = [
  {
    key: 'indigo',
    label: '브라스',
    dotClass: 'bg-gold',
    badgeClass: 'bg-gold-tint text-gold-deep border-gold-line-strong',
    iconClass: 'text-gold',
  },
  {
    key: 'emerald',
    label: '포레스트',
    dotClass: 'bg-olive',
    badgeClass: 'bg-olive-tint text-olive border-olive-line',
    iconClass: 'text-olive',
  },
  {
    key: 'amber',
    label: '앰버',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    iconClass: 'text-amber-500',
  },
  {
    key: 'rose',
    label: '테라코타',
    dotClass: 'bg-clay',
    badgeClass: 'bg-clay-tint text-clay border-clay-line',
    iconClass: 'text-clay',
  },
  {
    key: 'sky',
    label: '오션',
    dotClass: 'bg-sea',
    badgeClass: 'bg-sea-tint text-sea border-sea-line',
    iconClass: 'text-sea',
  },
  {
    key: 'violet',
    label: '플럼',
    dotClass: 'bg-[#7d4a6e]',
    badgeClass: 'bg-[#f3e6ef] text-[#6d3a5e] border-[#dfc2d6]',
    iconClass: 'text-[#a9719a]',
  },
  {
    key: 'slate',
    label: '딥 틸',
    dotClass: 'bg-teal',
    badgeClass: 'bg-teal-tint text-teal border-teal-line',
    iconClass: 'text-teal',
  },
] as const;

export function getProjectColorOption(color?: string | null): ProjectColorOption {
  const matched = PROJECT_COLOR_OPTIONS.find((opt) => opt.key === color);
  return matched ?? PROJECT_COLOR_OPTIONS[0];
}
