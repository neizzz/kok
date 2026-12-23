import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, FolderKanban, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  getProjectColorOption,
  PROJECT_COLOR_OPTIONS,
  type Project,
} from '../../domain/entities/project.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

interface ProjectManagerModalProps {
  open: boolean;
  projects: Project[];
  onClose: () => void;
  onDeleted?: (projectId: string) => void;
}

export function ProjectManagerModal({
  open,
  projects,
  onClose,
  onDeleted,
}: ProjectManagerModalProps) {
  const qc = useQueryClient();
  const { useCases } = useAppServices();

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newColor, setNewColor] = useState<string>('indigo');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editColor, setEditColor] = useState<string>('indigo');

  const createMut = useMutation({
    mutationFn: () =>
      useCases.projects.createProject({
        name: newName.trim(),
        description: newDescription.trim(),
        color: newColor,
      }),
    onSuccess: () => {
      setNewName('');
      setNewDescription('');
      setNewColor('indigo');
      setErrorMsg(null);
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  const updateMut = useMutation({
    mutationFn: (projectId: string) =>
      useCases.projects.updateProject(projectId, {
        name: editName.trim(),
        description: editDescription.trim(),
        color: editColor,
      }),
    onSuccess: () => {
      setEditingId(null);
      setErrorMsg(null);
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (project: Project) => useCases.projects.deleteProject(project.id, project.name),
    onSuccess: (_void, project) => {
      setErrorMsg(null);
      if (editingId === project.id) setEditingId(null);
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['jobs'] });
      onDeleted?.(project.id);
    },
    onError: (err: Error) => {
      setErrorMsg(err.message);
    },
  });

  if (!open) return null;

  const startEdit = (project: Project) => {
    setEditingId(project.id);
    setEditName(project.name);
    setEditDescription(project.description);
    setEditColor(project.color ?? 'indigo');
    setErrorMsg(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setErrorMsg('프로젝트 이름을 입력하세요.');
      return;
    }
    createMut.mutate();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-manager-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-indigo-600" />
            <h2 id="project-manager-title" className="text-sm font-bold text-slate-900">
              프로젝트 관리
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-xs font-bold text-slate-700">새 프로젝트 만들기</div>
            <div className="space-y-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="프로젝트 이름 (예: AI 주간 리포트)"
                maxLength={100}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="설명 (선택)"
                maxLength={500}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                {PROJECT_COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setNewColor(opt.key)}
                    title={opt.label}
                    aria-label={`색상 ${opt.label}`}
                    className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform ${opt.dotClass} ${
                      newColor === opt.key ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    {newColor === opt.key && <Check className="w-3 h-3 text-white" />}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={createMut.isPending || !newName.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                추가
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                등록된 프로젝트 ({projects.length})
              </span>
              <span className="text-[11px] text-slate-400">
                삭제 시 소속 컨텐츠는 미분류로 이동
              </span>
            </div>

            {projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                아직 생성된 프로젝트가 없습니다.
              </div>
            ) : (
              <div className="space-y-2">
                {projects.map((project) => {
                  const isEditing = editingId === project.id;
                  const colorOpt = getProjectColorOption(project.color);

                  if (isEditing) {
                    return (
                      <div
                        key={project.id}
                        className="rounded-xl border border-indigo-300 bg-indigo-50/40 p-3 space-y-2.5"
                      >
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          maxLength={100}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="설명 (선택)"
                          maxLength={500}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {PROJECT_COLOR_OPTIONS.map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => setEditColor(opt.key)}
                                title={opt.label}
                                className={`w-5 h-5 rounded-full flex items-center justify-center ${opt.dotClass} ${
                                  editColor === opt.key ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : 'opacity-70 hover:opacity-100'
                                }`}
                              >
                                {editColor === opt.key && <Check className="w-3 h-3 text-white" />}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-600 hover:bg-slate-50"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              disabled={updateMut.isPending || !editName.trim()}
                              onClick={() => updateMut.mutate(project.id)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold"
                            >
                              저장
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={project.id}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex items-start gap-2.5">
                        <span className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${colorOpt.dotClass}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {project.name}
                          </div>
                          {project.description && (
                            <div className="text-[11px] text-slate-500 line-clamp-1">
                              {project.description}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(project)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                          aria-label={`${project.name} 수정`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deleteMut.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `'${project.name}' 프로젝트를 삭제하시겠습니까?\n소속된 컨텐츠는 삭제되지 않고 미분류로 이동합니다.`,
                              )
                            ) {
                              deleteMut.mutate(project);
                            }
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                          aria-label={`${project.name} 삭제`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
