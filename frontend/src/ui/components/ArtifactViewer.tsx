import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Code2, Eye, Pencil } from 'lucide-react';
import {
  extractHoloboxEmbed,
  type ArtifactPayload,
} from '../../domain/entities/artifact.ts';
import { HoloboxStageEmbed } from './HoloboxStageEmbed.tsx';

interface ArtifactViewerProps {
  artifact: ArtifactPayload;
  sourceName?: string;
  jobTitle?: string;
  editable?: boolean;
  onChange?: (updated: ArtifactPayload) => void;
}

export function ArtifactViewer({
  artifact,
  sourceName,
  jobTitle,
  editable = false,
  onChange,
}: ArtifactViewerProps) {
  const [tab, setTab] = useState<'preview' | 'edit' | 'json'>('preview');
  const holoboxEmbed = extractHoloboxEmbed(
    { source_name: sourceName, title: jobTitle },
    artifact,
  );

  const tabBtn = (key: 'preview' | 'edit' | 'json', label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
        tab === key
          ? 'bg-indigo-600 text-white shadow-xs'
          : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
        <div>
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            산출물 ({artifact.content_type})
          </div>
          <h3 className="text-base font-semibold text-slate-900 mt-0.5">
            {artifact.title || '(제목 없음)'}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-slate-200">
          {tabBtn('preview', '미리보기', <Eye className="w-3.5 h-3.5" />)}
          {editable && tabBtn('edit', '인라인 수정', <Pencil className="w-3.5 h-3.5" />)}
          {tabBtn('json', 'Raw JSON', <Code2 className="w-3.5 h-3.5" />)}
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {tab === 'preview' && (
          <div className="space-y-5">
            {holoboxEmbed && (
              <HoloboxStageEmbed config={holoboxEmbed} variant="detail" />
            )}

            {artifact.media && artifact.media.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {artifact.media.map((m, idx) => (
                  <figure
                    key={`${m.url}-${idx}`}
                    className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                  >
                    {m.type === 'image' ? (
                      <img src={m.url} alt={m.caption || 'media'} className="w-full h-56 object-cover" />
                    ) : m.type === 'video' ? (
                      <video src={m.url} controls className="w-full max-h-64 bg-black" />
                    ) : (
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block p-4 text-sm text-indigo-600 underline break-all"
                      >
                        {m.url}
                      </a>
                    )}
                    {m.caption && (
                      <figcaption className="px-3 py-2 text-xs text-slate-600 border-t border-slate-200">
                        {m.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}

            {artifact.content_type === 'markdown' ? (
              <div className="markdown-body">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {artifact.body || '_본문 내용이 비어 있습니다._'}
                </ReactMarkdown>
              </div>
            ) : (
              <pre className="whitespace-pre-wrap text-sm text-slate-800 bg-slate-50 p-4 rounded-lg border border-slate-200 font-mono">
                {artifact.body}
              </pre>
            )}

            {artifact.metadata && Object.keys(artifact.metadata).length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-500 mb-2">메타데이터</div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(artifact.metadata).map(([k, v]) => (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 text-xs text-slate-700"
                    >
                      <span className="font-semibold text-slate-500">{k}:</span>
                      <span>{typeof v === 'object' ? JSON.stringify(v) : String(v ?? '-')}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'edit' && editable && onChange && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">제목</label>
              <input
                type="text"
                value={artifact.title}
                onChange={(e) => onChange({ ...artifact, title: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                본문 (Markdown / Text) — 승인 시 수정된 내용이 n8n으로 전달됩니다
              </label>
              <textarea
                rows={14}
                value={artifact.body}
                onChange={(e) => onChange({ ...artifact, body: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {tab === 'json' && (
          <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg text-xs overflow-x-auto leading-relaxed">
            {JSON.stringify(artifact, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
