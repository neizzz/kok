import { ValidationError } from '../errors.js';

export const PROJECT_COLOR_KEYS = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
] as const;

export type ProjectColor = (typeof PROJECT_COLOR_KEYS)[number];

export interface ProjectProps {
  id: string;
  name: string;
  description: string;
  color: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizeProjectName(name: string): string {
  return name.trim().toLowerCase();
}

function validateProjectName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError('프로젝트 이름은 비어 있을 수 없습니다.');
  }
  if (trimmed.length > 100) {
    throw new ValidationError('프로젝트 이름은 100자 이하로 입력하세요.');
  }
  return trimmed;
}

function normalizeDescription(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed.length > 500) {
    throw new ValidationError('프로젝트 설명은 500자 이하로 입력하세요.');
  }
  return trimmed;
}

function normalizeColor(raw?: string | null): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim().toLowerCase();
  return trimmed || null;
}

export class Project {
  private readonly props: ProjectProps;

  constructor(props: ProjectProps) {
    this.props = { ...props };
  }

  static create(params: {
    id: string;
    name: string;
    description?: string | null;
    color?: string | null;
    now: Date;
  }): Project {
    return new Project({
      id: params.id,
      name: validateProjectName(params.name),
      description: normalizeDescription(params.description),
      color: normalizeColor(params.color),
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get normalizedName(): string {
    return normalizeProjectName(this.props.name);
  }
  get description(): string {
    return this.props.description;
  }
  get color(): string | null {
    return this.props.color;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toProps(): ProjectProps {
    return { ...this.props };
  }

  update(params: {
    name?: string;
    description?: string | null;
    color?: string | null;
    now: Date;
  }): Project {
    return new Project({
      ...this.props,
      name: params.name !== undefined ? validateProjectName(params.name) : this.props.name,
      description:
        params.description !== undefined
          ? normalizeDescription(params.description)
          : this.props.description,
      color: params.color !== undefined ? normalizeColor(params.color) : this.props.color,
      updatedAt: params.now,
    });
  }
}
