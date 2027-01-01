import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, ExternalLink, Pencil } from 'lucide-react';
import {
  extractHoloboxEmbed,
  extractRigViewer,
  isInstagramReelMedia,
  instagramEmbedWithoutCaption,
  mediaOwnerHandle,
  reelSourcePageUrl,
  type ArtifactPayload,
  type MediaItem,
} from '../../domain/entities/artifact.ts';
import {
  buildContextualMediaLayout,
  groupContextualUnits,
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
  const reel = isInstagramReelMedia(item);
  const sourceUrl = reel ? reelSourcePageUrl(item) : null;
  const owner = reel ? mediaOwnerHandle(item) : null;
  return (
    <figure className="relative rounded-lg border border-white/15 overflow-hidden bg-black/30">
      <iframe
        // 직링크가 없는 옛 릴스용 폴백. 캡션 붙은 임베드 주소는 재생 면적만 남긴다.
        src={reel ? instagramEmbedWithoutCaption(item.url) : item.url}
        title={item.caption || '임베드 플레이어'}
        loading="lazy"
        allow="autoplay; encrypted-media; fullscreen; clipboard-write"
        className="w-full h-[560px] bg-white/95 border-0"
      />
      {owner && (
        <span className="pointer-events-none absolute left-2 top-2 max-w-[60%] truncate rounded-full bg-black/60 px-2 py-1 text-[11px] font-semibold text-white/90">
          @{owner}
        </span>
      )}
      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[11px] font-semibold text-white/90 hover:bg-black/80"
          title="Instagram 원문 열기"
          aria-label="Instagram 원문 열기"
        >
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
      {/* 릴스는 캡션 · 통계를 영상에 겹치지 않게 두지 않는다 (영상 영역만 남긴다). */}
      {item.caption && !reel && (
        <figcaption className="px-3 py-1.5 text-xs text-paper/65 border-t border-white/10 leading-snug">
          {item.caption}
        </figcaption>
      )}
    </figure>
  );
}

/**
 * 릴스 직링크를 Kok 안에서 자체 재생한다 (인스타그램 랜딩으로 벗어나지 않는다).
 * 음소거 루프 재생이라 브라우저 autoplay 정책을 통과하고, 화면에서 사라지면 멈춘다.
 */
function VideoFigure({ item, compact = false }: { item: MediaItem; compact?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const reel = isInstagramReelMedia(item);
  const owner = reel ? mediaOwnerHandle(item) : null;
  const sourceUrl = reel ? reelSourcePageUrl(item) : null;

  // URL 이 바뀐 새 항목이면 실패 상태를 잊고 다시 시도한다.
  useEffect(() => setFailed(false), [item.url]);

  // 릴스 여러 개를 한 화면에 두어도 보이는 것만 돈다 (소리 · 리소스 충돌 방지).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !reel || failed) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void video.play().catch(() => undefined);
        else video.pause();
      },
      { threshold: 0.6 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [reel, failed]);

  return (
    <figure className="relative rounded-lg border border-white/15 overflow-hidden bg-black">
      {failed ? (
        // 인스타그램 직링크는 서명된 임시 주소라 시간이 지나면 죽는다 → 원문으로 안내한다.
        <div
          className={`flex w-full flex-col items-center justify-center gap-2.5 p-4 text-center ${
            compact ? 'max-h-[420px]' : 'max-h-[520px]'
          }`}
        >
          <span className="text-xs leading-snug text-paper/70">
            영상을 불러오지 못했습니다.
            <br />
            직링크가 만료된 릴스일 수 있어요.
          </span>
          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
            >
              Instagram 열기
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      ) : (
        <video
          ref={videoRef}
          src={item.url}
          onError={() => setFailed(true)}
          className={`w-full object-contain bg-black ${compact ? 'max-h-[420px]' : 'max-h-[520px]'}`}
          // 릴스가 아니면 사용자 조작 전까지 재생하지 않는다. 릴스는 음소거로 즉시 돈다.
          autoPlay={reel}
          muted={reel}
          loop={reel}
          playsInline
          controls
          preload="metadata"
        />
      )}
      {owner && (
        // 캡션 · 통계 본문 대신 제작자 아이디만 영상 위에 얹는다 (영상 영역만 보여주기 위해).
        <span className="pointer-events-none absolute left-2 top-2 max-w-[60%] truncate rounded-full bg-black/60 px-2 py-1 text-[11px] font-semibold text-white/90">
          @{owner}
        </span>
      )}
      {sourceUrl && !failed && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[11px] font-semibold text-white/90 hover:bg-black/80"
          title="Instagram 원문 열기"
          aria-label="Instagram 원문 열기"
        >
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </figure>
  );
}

function MediaFigure({ item, compact = false }: { item: MediaItem; compact?: boolean }) {
  if (item.type === 'embed') return <EmbedPlayer item={item} />;
  if (item.type === 'video') return <VideoFigure item={item} compact={compact} />;
  return <ImageFigure item={item} compact={compact} />;
}

function InlineMediaGallery({ images }: { images: MediaItem[] }) {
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

/** 릴스 전용 격자: 본문 없이 영상 면적만, 여러 개가 한 화면에 들어가도록 좁게 쌓는다. */
function ReelGallery({ images }: { images: MediaItem[] }) {
  if (images.length === 0) return null;
  const single = images.length === 1;
  return (
    <div
      className={`my-3 grid gap-3 ${
        single ? 'grid-cols-1 max-w-xs' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
      }`}
    >
      {images.map((m, idx) => (
        <MediaFigure key={`${m.url}-${idx}`} item={m} compact />
      ))}
    </div>
  );
}

function NonImageMediaGrid({ items }: { items: MediaItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {items.map((m, idx) =>
        m.type === 'video' || m.type === 'embed' ? (
          // 영상 · 임베드는 본문 안에서와 같은 플레이어를 쓴다 (자체 재생 규칙을 중복 구현하지 않는다).
          <MediaFigure key={`${m.url}-${idx}`} item={m} compact />
        ) : (
          <figure
            key={`${m.url}-${idx}`}
            className="rounded-lg border border-line overflow-hidden bg-cream"
          >
            {m.type === 'audio' ? (
              <div className="p-3 bg-charcoal">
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
        ),
      )}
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
    // 임베드 플레이어와 세로 영상은 본문과 나란히 둬도 될 만큼 넓은 면적이 필요하다.
    const hasWideMedia = segment.images.some((img) => img.type === 'embed' || img.type === 'video');
    return (
      <div
        className={`my-3 rounded-xl border border-white/12 bg-white/[0.03] p-3.5 sm:p-4 gap-4 ${
          isSingleImage ? 'flex flex-col sm:flex-row items-start' : 'space-y-3'
        }`}
      >
        <div
          className={
            isSingleImage
              ? hasWideMedia
                ? 'w-full sm:w-[340px] md:w-[380px] shrink-0'
                : 'w-full sm:w-56 md:w-64 shrink-0'
              : ''
          }
        >
          {isSingleImage ? (
            <MediaFigure item={segment.images[0]} compact />
          ) : (
            <InlineMediaGallery images={segment.images} />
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
      <InlineMediaGallery images={segment.images} />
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
  // 릴스 항목은 본문 텍스트를 걷어내고 이어 붙인 영상만 보여주므로 단위로 묶는다.
  const renderUnits = mediaLayout ? groupContextualUnits(mediaLayout.segments) : [];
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

              {renderUnits.length > 0 ? (
                <div className="space-y-1">
                  {renderUnits.map((unit) =>
                    unit.kind === 'reel-gallery' ? (
                      <ReelGallery key={unit.key} images={unit.images} />
                    ) : (
                      <ContextualSegmentBlock key={unit.key} segment={unit.segment} />
                    ),
                  )}
                </div>
              ) : (
                <div className="markdown-body">
                  <MarkdownBlock content="_본문 내용이 비어 있습니다._" />
                </div>
              )}

              {mediaLayout.unmatchedMedia.length > 0 && (
                <section className="pt-2 space-y-2.5">
                  <div className="text-xs font-medium text-paper/60">첨부 미디어</div>
                  <InlineMediaGallery images={mediaLayout.unmatchedMedia} />
                </section>
              )}
            </>
          ) : (
            <>
              {fallbackImages.length > 0 && <InlineMediaGallery images={fallbackImages} />}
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
