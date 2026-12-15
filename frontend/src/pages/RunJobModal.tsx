import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play, X } from 'lucide-react';
import { api } from '../api/client';
import { DynamicInputForm } from '../components/DynamicInputForm';
import type { Blueprint } from '../types/domain';

interface RunJobModalProps {
  blueprint: Blueprint;
  onClose: () => void;
}

export function RunJobModal({ blueprint, onClose }: RunJobModalProps) {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const initialDefaults: Record<string, unknown> = {};
  for (const field of blueprint.input_schema) {
    if (field.default_value !== undefined && field.default_value !== null) {
      initialDefaults[field.key] = field.default_value;
    }
  }

  const [title, setTitle] = useState('');
  const [inputs, setInputs] = useState<Record<string, unknown>>(initialDefaults);
  const [error, setError] = useState<string | null>(null);

  const runMut = useMutation({
    mutationFn: api.createJob,
    onSuccess: (job) => {
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      onClose();
      navigate(`/jobs/${job.id}`);
    },
    onError: (err: Error) => setError(err.message),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    runMut.mutate({
      blueprint_id: blueprint.id,
      title: title.trim() || undefined,
      inputs,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-indigo-600">{blueprint.name}</div>
            <h2 className="text-base font-bold text-slate-900">새 컨텐츠 생성 실행</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              작업 이름 (선택 — 비워두면 주제에서 자동 생성)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 12월 2주차 기술 블로그 초안"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <DynamicInputForm
            schema={blueprint.input_schema}
            values={inputs}
            onChange={setInputs}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={runMut.isPending}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              <Play className="w-4 h-4" />
              {runMut.isPending ? '실행 요청 중...' : 'n8n 워크플로 실행'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
