import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Pencil } from 'lucide-react';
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

interface ArtifactViewerProps {
  artifact: ArtifactPayload;
  sourceName?: string;
  jobTitle?: string;
  /** 검토 대기 중인 본문만 수정할 수 있다. */
  editable?: boolean;
  onChange?: (updated: ArtifactPayload) => void;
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

function EmbedPlayer({ item }: { item: MediaItem }) {
  return (
    <figure className="rounded-lg border border-white/15 overflow-hidden bg-black/30">
      <iframe
        src={item.url}
        title={item.caption || '임베드 플레이어'}
        loading="lazy"
        allow="autoplay; encrypted-media; fullscreen; clipboard-write"
        className="w-full h-[560px] bg-white/95 border-0"
      />
      {item.caption && (
        <figcaption className="px-3 py-1.5 text-xs text-paper/65 border-t border-white/10 leading-snug">
          {item.caption}
        </figcaption>
      )}
    </figure>
  );
}

function MediaFigure({ item, compact = false }: { item: MediaItem; compact?: boolean }) {
  if (item.type === 'embed') return <EmbedPlayer item={item} />;
  return <ImageFigure item={item} compact={compact} />;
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
        <MediaFigure key={`${img.url}-${idx}`} item={img} />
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
            <div className="p-3 bg-charcoal">
              <audio src={m.url} controls className="w-full" />
            </div>
          ) : m.type === 'embed' ? (
            <iframe
              src={m.url}
              title={m.caption || '임베드 플레이어'}
              loading="lazy"
              allow="autoplay; encrypted-media; fullscreen; clipboard-write"
              className="w-full h-[560px] bg-white/95 border-0"
            />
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
    const hasEmbed = segment.images.some((img) => img.type === 'embed');
    return (
      <div
        className={`my-3 rounded-xl border border-white/12 bg-white/[0.03] p-3.5 sm:p-4 gap-4 ${
          isSingleImage ? 'flex flex-col sm:flex-row items-start' : 'space-y-3'
        }`}
      >
        <div
          className={
            isSingleImage
              ? hasEmbed
                ? 'w-full sm:w-[340px] md:w-[380px] shrink-0'
                : 'w-full sm:w-56 md:w-64 shrink-0'
              : ''
          }
        >
          {isSingleImage ? (
            <MediaFigure item={segment.images[0]} compact />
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
  onChange,
}: ArtifactViewerProps) {
  // 보기 형식을 고르는 탭은 없다: 본문 위 토글로 수정 모드만 켜고 끈다.
  const [editing, setEditing] = useState(false);
  const showEditor = editable && editing && Boolean(onChange);

  // 더 이상 수정할 대상이 아니게 되면(승인·폐기 등) 편집 모드에 머무르지 않는다.
  useEffect(() => {
    if (!editable) setEditing(false);
  }, [editable]);

  const rigViewer = extractRigViewer(artifact);
  const holoboxEmbed = rigViewer
    ? null
    : extractHoloboxEmbed({ source_name: sourceName, title: jobTitle }, artifact);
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
      {editable && (
        <div className="flex justify-end pb-2.5">
          <button
            type="button"
            onClick={() => setEditing((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
              showEditor
                ? 'border-gold-line-strong bg-gold text-ink hover:bg-gold-line-strong'
                : 'border-gold/40 bg-gold/10 text-gold hover:bg-gold/20'
            }`}
          >
            {showEditor ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
            {showEditor ? '수정 완료' : '인라인 수정'}
          </button>
        </div>
      )}

      {showEditor ? (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-paper/70 mb-1">제목</label>
            <input
              type="text"
              value={artifact.title}
              onChange={(e) => onChange?.({ ...artifact, title: e.target.value })}
              className="w-full rounded-lg bg-charcoal text-paper border border-line-soft px-3 py-2 text-sm focus:border-gold focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-paper/70 mb-1">
              본문 (Markdown / Text) — 승인 시 수정된 내용이 n8n으로 전달됩니다
            </label>
            <textarea
              rows={14}
              value={artifact.body}
              onChange={(e) => onChange?.({ ...artifact, body: e.target.value })}
              className="w-full rounded-lg bg-charcoal text-paper border border-line-soft px-3 py-2 text-sm font-mono focus:border-gold focus:outline-none"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {rigViewer && <RigComparePlayer config={rigViewer} />}

          {holoboxEmbed && <HoloboxStageEmbed config={holoboxEmbed} variant="detail" />}

          {isMarkdown && mediaLayout ? (
            <>
              <NonImageMediaGrid items={mediaLayout.nonImageMedia} />

              {mediaLayout.segments.length > 0 ? (
                <div className="space-y-1">
                  {mediaLayout.segments.map((segment, idx) => (
                    <ContextualSegmentBlock key={`${segment.kind}-${idx}`} segment={segment} />
                  ))}
                </div>
              ) : (
                <div className="markdown-body">
                  <MarkdownBlock content="_본문 내용이 비어 있습니다._" />
                </div>
              )}

              {mediaLayout.unmatchedMedia.length > 0 && (
                <section className="pt-2 space-y-2.5">
                  <div className="text-xs font-medium text-paper/60">첨부 미디어</div>
                  <InlineImageGallery images={mediaLayout.unmatchedMedia} />
                </section>
              )}
            </>
          ) : (
            <>
              {fallbackImages.length > 0 && <InlineImageGallery images={fallbackImages} />}
              <NonImageMediaGrid items={fallbackNonImages} />
              <pre className="whitespace-pre-wrap text-sm text-paper bg-cream p-4 rounded-lg border border-line font-mono">
                {artifact.body}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  );
}
