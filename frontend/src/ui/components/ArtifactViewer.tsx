import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Code2, Eye, Pencil } from 'lucide-react';
import {
  extractHoloboxEmbed,
  extractRigViewer,
  type ArtifactPayload,
  type MediaItem,
} from '../../domain/entities/artifact.ts';
import {
  buildContextualMediaLayout,
  type ContextualContentSegment,
} from '../../domain/entities/artifactMediaLayout.ts';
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

function MarkdownBlock({ content }: { content: string }) {
  return (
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
      {content}
    </ReactMarkdown>
  );
}

function ImageFigure({
  item,
  compact = false,
}: {
  item: MediaItem;
  compact?: boolean;
}) {
  return (
    <figure className="rounded-lg border border-white/15 overflow-hidden bg-black/30">
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer"
        className="block"
        title="원본 이미지 열기"
      >
        <img
          src={item.url}
          alt={item.caption || 'media'}
          loading="lazy"
          className={`w-full object-contain bg-black/20 ${compact ? 'max-h-72' : 'max-h-96'}`}
        />
      </a>
      {item.caption && (
        <figcaption className="px-3 py-1.5 text-xs text-paper/65 border-t border-white/10 leading-snug">
          {item.caption}
        </figcaption>
      )}
    </figure>
  );
}

function InlineImageGallery({ images }: { images: MediaItem[] }) {
  if (images.length === 0) return null;
  return (
    <div
      className={
        images.length === 1
          ? 'max-w-xl'
          : 'grid grid-cols-1 sm:grid-cols-2 gap-3'
      }
    >
      {images.map((img, idx) => (
        <ImageFigure key={`${img.url}-${idx}`} item={img} />
      ))}
    </div>
  );
}

function NonImageMediaGrid({ items }: { items: MediaItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {items.map((m, idx) => (
        <figure
          key={`${m.url}-${idx}`}
          className="rounded-lg border border-line overflow-hidden bg-cream"
        >
          {m.type === 'video' ? (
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
  );
}

function ContextualSegmentBlock({ segment }: { segment: ContextualContentSegment }) {
  if (segment.kind === 'markdown') {
    return (
      <div className="markdown-body">
        <MarkdownBlock content={segment.markdown} />
      </div>
    );
  }

  if (segment.kind === 'list-item') {
    const isSingleImage = segment.images.length === 1;
    return (
      <div
        className={`my-3 rounded-xl border border-white/12 bg-white/[0.03] p-3.5 sm:p-4 gap-4 ${
          isSingleImage ? 'flex flex-col sm:flex-row items-start' : 'space-y-3'
        }`}
      >
        <div className={isSingleImage ? 'w-full sm:w-56 md:w-64 shrink-0' : ''}>
          {isSingleImage ? (
            <ImageFigure item={segment.images[0]} compact />
          ) : (
            <InlineImageGallery images={segment.images} />
          )}
        </div>
        <div className="min-w-0 flex-1 markdown-body [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
          <MarkdownBlock content={segment.markdown} />
        </div>
      </div>
    );
  }

  return (
    <section className="my-4 rounded-xl border border-white/12 bg-white/[0.03] p-4 sm:p-5 space-y-3">
      {segment.headingMarkdown && (
        <div className="markdown-body [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
          <MarkdownBlock content={segment.headingMarkdown} />
        </div>
      )}
      <InlineImageGallery images={segment.images} />
      {segment.markdown && (
        <div className="markdown-body [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
          <MarkdownBlock content={segment.markdown} />
        </div>
      )}
    </section>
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
  const isMarkdown = artifact.content_type === 'markdown';
  const mediaLayout = isMarkdown
    ? buildContextualMediaLayout(artifact.body || '', artifact.media)
    : null;
  const fallbackImages = !isMarkdown
    ? (artifact.media ?? []).filter((m) => m.type === 'image' && Boolean(m.url))
    : [];
  const fallbackNonImages = !isMarkdown
    ? (artifact.media ?? []).filter((m) => m.type !== 'image')
    : [];

  return (
    <div>
        {activeTab === 'preview' && (
          <div className="space-y-5">
            {rigViewer && <RigComparePlayer config={rigViewer} />}

            {holoboxEmbed && (
              <HoloboxStageEmbed config={holoboxEmbed} variant="detail" />
            )}

            {isMarkdown && mediaLayout ? (
              <>
                <NonImageMediaGrid items={mediaLayout.nonImageMedia} />

                {mediaLayout.segments.length > 0 ? (
                  <div className="space-y-1">
                    {mediaLayout.segments.map((segment, idx) => (
                      <ContextualSegmentBlock
                        key={`${segment.kind}-${idx}`}
                        segment={segment}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="markdown-body">
                    <MarkdownBlock content="_본문 내용이 비어 있습니다._" />
                  </div>
                )}

                {mediaLayout.unmatchedImages.length > 0 && (
                  <section className="pt-2 space-y-2.5">
                    <div className="text-xs font-medium text-paper/60">첨부 이미지</div>
                    <InlineImageGallery images={mediaLayout.unmatchedImages} />
                  </section>
                )}
              </>
            ) : (
              <>
                {fallbackImages.length > 0 && (
                  <InlineImageGallery images={fallbackImages} />
                )}
                <NonImageMediaGrid items={fallbackNonImages} />
                <pre className="whitespace-pre-wrap text-sm text-charcoal bg-cream p-4 rounded-lg border border-line font-mono">
                  {artifact.body}
                </pre>
              </>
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
