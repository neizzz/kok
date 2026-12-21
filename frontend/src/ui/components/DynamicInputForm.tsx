import type { InputFieldDef } from '../../domain/entities/blueprint.ts';

interface DynamicInputFormProps {
  schema: InputFieldDef[];
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}

export function DynamicInputForm({ schema, values, onChange }: DynamicInputFormProps) {
  const setField = (key: string, val: unknown) => {
    onChange({ ...values, [key]: val });
  };

  if (schema.length === 0) {
    return (
      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-700">
          입력 파라미터 (Topic / 자유 입력)
        </label>
        <input
          type="text"
          value={String(values.topic ?? '')}
          onChange={(e) => setField('topic', e.target.value)}
          placeholder="컨텐츠 주제 또는 실행 파라미터를 입력하세요"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {schema.map((field) => {
        const rawVal = values[field.key] ?? field.default_value ?? '';
        return (
          <div key={field.key}>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {field.label}
              {field.required && <span className="text-rose-500 ml-0.5">*</span>}
              <span className="ml-2 font-mono font-normal text-slate-400">{field.key}</span>
            </label>

            {field.type === 'textarea' ? (
              <textarea
                rows={4}
                required={field.required}
                placeholder={field.placeholder}
                value={String(rawVal)}
                onChange={(e) => setField(field.key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            ) : field.type === 'select' ? (
              <select
                required={field.required}
                value={String(rawVal)}
                onChange={(e) => setField(field.key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="">선택하세요</option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : field.type === 'number' ? (
              <input
                type="number"
                required={field.required}
                placeholder={field.placeholder}
                value={rawVal === '' ? '' : Number(rawVal)}
                onChange={(e) =>
                  setField(field.key, e.target.value === '' ? '' : Number(e.target.value))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            ) : field.type === 'tags' ? (
              <input
                type="text"
                required={field.required}
                placeholder={field.placeholder || '쉼표(,)로 구분해 입력'}
                value={Array.isArray(rawVal) ? rawVal.join(', ') : String(rawVal)}
                onChange={(e) =>
                  setField(
                    field.key,
                    e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  )
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            ) : (
              <input
                type="text"
                required={field.required}
                placeholder={field.placeholder}
                value={String(rawVal)}
                onChange={(e) => setField(field.key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
