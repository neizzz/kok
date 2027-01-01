import { Folder } from 'lucide-react';
import { getProjectColorOption, type Project } from '../../domain/entities/project.ts';

/** 텍스트 프로젝트 라벨을 대체하는 프로젝트별 색상의 폴더 아이콘 (이름은 툴팁으로만 노출). */
export function ProjectIcon({ project }: { project: Project }) {
  const color = getProjectColorOption(project.color);
  return (
    <span
      title={project.name}
      aria-label={`프로젝트 ${project.name}`}
      className="inline-flex items-center shrink-0"
    >
      <Folder className={`w-3.5 h-3.5 ${color.iconClass}`} />
    </span>
  );
}
