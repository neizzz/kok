import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Play, Repeat, X } from 'lucide-react';
import { api } from '../api/client';
import { DynamicInputForm } from '../components/DynamicInputForm';
import type { Blueprint } from '../types/domain';

interface RunJobModalProps {
  blueprint: Blueprint;
  onClose: () => void;
}

type TriggerMode = 'now' | 'once' | 'cron';

const CRON_PRESETS: Array<{ label: string; expr: string }> = [
  { label: '매일 오전 9시', expr: '0 9 * * *' },
  { label: '평일 오전 9시', expr: '0 9 * * 1-5' },
  { label: '매주 월요일 오전 9시', expr: '0 9 * * 1' },
  { label: '매시간 정각', expr: '0 * * * *' },
];

function defaultDateTimeLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

  const [mode, setMode] = useState<TriggerMode>('now');
  const [title, setTitle] = useState('');
  const [inputs, setInputs] = useState<Record<string, unknown>>(initialDefaults);
  const [runAtLocal, setRunAtLocal] = useState(defaultDateTimeLocal);
  const [cronExpr, setCronExpr] = useState('0 9 * * 1-5');
  const [timezone, setTimezone] = useState('Asia/Seoul');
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

  const scheduleMut = useMutation({
    mutationFn: api.createSchedule,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['schedules'] });
      onClose();
      navigate('/schedules');
    },
    onError: (err: Error) => setError(err.message),
  });

  const isPending = runMut.isPending || scheduleMut.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'now') {
      runMut.mutate({
        blueprint_id: blueprint.id,
        title: title.trim() || undefined,
        inputs,
      });
      return;
    }

    if (mode === 'once') {
      const parsed = new Date(runAtLocal);
      if (Number.isNaN(parsed.getTime())) {
        setError('유효한 예약 날짜와 시간을 선택해주세요.');
        return;
      }
      scheduleMut.mutate({
        blueprint_id: blueprint.id,
        title: title.trim() || undefined,
        inputs,
        schedule_type: 'once',
        run_at: parsed.toISOString(),
        timezone,
      });
      return;
    }

    scheduleMut.mutate({
      blueprint_id: blueprint.id,
      title: title.trim() || undefined,
      inputs,
      schedule_type: 'cron',
      cron_expr: cronExpr.trim(),
      timezone,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <div className="text-xs font-medium text-indigo-600">{blueprint.name}</div>
            <h2 className="text-base font-bold text-slate-900">새 컨텐츠 생성 실행 / 예약</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* Trigger Mode Selector */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setMode('now')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'now'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              즉시 실행
            </button>
            <button
              type="button"
              onClick={() => setMode('once')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'once'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              1회 예약
            </button>
            <button
              type="button"
              onClick={() => setMode('cron')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'cron'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              반복 예약
            </button>
          </div>

          {mode === 'once' && (
            <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200/80 space-y-2">
              <label className="block text-xs font-semibold text-indigo-950">
                실행 예약 일시
              </label>
              <input
                type="datetime-local"
                required
                value={runAtLocal}
                onChange={(e) => setRunAtLocal(e.target.value)}
                className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <p className="text-[11px] text-indigo-700">
                지정된 시각에 자동으로 워크플로를 트리거하고 1회 실행 후 완료 처리됩니다.
              </p>
            </div>
          )}

          {mode === 'cron' && (
            <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200/80 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {CRON_PRESETS.map((preset) => (
                  <button
                    key={preset.expr}
                    type="button"
                    onClick={() => setCronExpr(preset.expr)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      cronExpr === preset.expr
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-indigo-950 mb-1">
                    Cron 표현식 (분 시 일 월 요일)
                  </label>
                  <input
                    type="text"
                    required
                    value={cronExpr}
                    onChange={(e) => setCronExpr(e.target.value)}
                    placeholder="0 9 * * 1-5"
                    className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-950 mb-1">
                    타임존
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="Asia/Seoul">Asia/Seoul</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York</option>
                  </select>
                </div>
              </div>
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
              placeholder="예: 매주 월요일 기술 블로그 초안"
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
              disabled={isPending}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              {mode === 'now' ? <Play className="w-4 h-4" /> : <CalendarClock className="w-4 h-4" />}
              {isPending
                ? '처리 중...'
                : mode === 'now'
                  ? 'n8n 워크플로 실행'
                  : '예약 등록하기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
