import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Code2, Eye, Pencil } from 'lucide-react';
import {
  extractHoloboxEmbed,
  extractRigViewer,
  type ArtifactPayload,
} from '../../domain/entities/artifact.ts';
import { HoloboxStageEmbed } from './HoloboxStageEmbed.tsx';
import { RigComparePlayer } from './RigComparePlayer.tsx';

export type ArtifactViewTab = 'preview' | 'edit' | 'json';

interface ArtifactViewerProps {
  artifact: ArtifactPayload;
  sourceName?: string;
  jobTitle?: string;
  editable?: boolean;
  tab: ArtifactViewTab;
  onTabChange: (tab: ArtifactViewTab) => void;
  onChange?: (updated: ArtifactPayload) => void;
}

export function ArtifactTabSwitcher({
  tab,
  editable,
  onChange,
}: {
  tab: ArtifactViewTab;
  editable: boolean;
  onChange: (tab: ArtifactViewTab) => void;
}) {
  const tabBtn = (key: ArtifactViewTab, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => onChange(key)}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
        tab === key
          ? 'bg-ink text-paper shadow-xs'
          : 'text-muted hover:bg-soft'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div className="inline-flex items-center gap-1 bg-white p-1 rounded-lg border border-line">
      {tabBtn('preview', '미리보기', <Eye className="w-3.5 h-3.5" />)}
      {editable && tabBtn('edit', '인라인 수정', <Pencil className="w-3.5 h-3.5" />)}
      {tabBtn('json', 'Raw JSON', <Code2 className="w-3.5 h-3.5" />)}
    </div>
  );
}

export function ArtifactViewer({
  artifact,
  sourceName,
  jobTitle,
  editable = false,
  tab,
  onTabChange,
  onChange,
}: ArtifactViewerProps) {
  const rigViewer = extractRigViewer(artifact);
  const holoboxEmbed = rigViewer
    ? null
    : extractHoloboxEmbed({ source_name: sourceName, title: jobTitle }, artifact);
  const activeTab: ArtifactViewTab = tab === 'edit' && !editable ? 'preview' : tab;

  return (
    <div>
        {activeTab === 'preview' && (
          <div className="space-y-5">
            {rigViewer && <RigComparePlayer config={rigViewer} />}

            {holoboxEmbed && (
              <HoloboxStageEmbed config={holoboxEmbed} variant="detail" />
            )}

            {artifact.media && artifact.media.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {artifact.media.map((m, idx) => (
                  <figure
                    key={`${m.url}-${idx}`}
                    className="rounded-lg border border-line overflow-hidden bg-cream"
                  >
                    {m.type === 'image' ? (
                      <img src={m.url} alt={m.caption || 'media'} className="w-full max-h-96 object-contain bg-soft" />
                    ) : m.type === 'video' ? (
                      <video src={m.url} controls className="w-full max-h-64 bg-black" />
                    ) : m.type === 'audio' ? (
                      <div className="p-3 bg-white">
                        <audio src={m.url} controls className="w-full" />
                      </div>
                    ) : (
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="block p-4 text-sm font-medium text-gold-deep hover:text-gold-deep underline break-all"
                      >
                        {m.caption || m.url}
                      </a>
                    )}
                    {m.caption && (
                      <figcaption className="px-3 py-2 text-xs text-muted border-t border-line">
                        {m.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}

            {artifact.content_type === 'markdown' ? (
              <div className="markdown-body">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ href, children, ...props }) => (
                      <a href={href} target="_blank" rel="noreferrer" {...props}>
                        {children}
                      </a>
                    ),
                  }}
                >
                  {artifact.body || '_본문 내용이 비어 있습니다._'}
                </ReactMarkdown>
              </div>
            ) : (
              <pre className="whitespace-pre-wrap text-sm text-charcoal bg-cream p-4 rounded-lg border border-line font-mono">
                {artifact.body}
              </pre>
            )}

          </div>
        )}

        {activeTab === 'edit' && editable && onChange && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-paper/70 mb-1">제목</label>
              <input
                type="text"
                value={artifact.title}
                onChange={(e) => onChange({ ...artifact, title: e.target.value })}
                className="w-full rounded-lg bg-white text-ink border border-line-soft px-3 py-2 text-sm focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-paper/70 mb-1">
                본문 (Markdown / Text) — 승인 시 수정된 내용이 n8n으로 전달됩니다
              </label>
              <textarea
                rows={14}
                value={artifact.body}
                onChange={(e) => onChange({ ...artifact, body: e.target.value })}
                className="w-full rounded-lg bg-white text-ink border border-line-soft px-3 py-2 text-sm font-mono focus:border-gold focus:outline-none"
              />
            </div>
          </div>
        )}

        {activeTab === 'json' && (
          <pre className="bg-charcoal text-soft p-4 rounded-lg text-xs overflow-x-auto leading-relaxed">
            {JSON.stringify(artifact, null, 2)}
          </pre>
        )}
    </div>
  );
}
