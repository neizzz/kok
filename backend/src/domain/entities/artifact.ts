export type ArtifactContentType = 'markdown' | 'text' | 'html' | 'json' | 'media';
export type MediaItemType = 'image' | 'video' | 'audio' | 'embed' | 'file';

export interface MediaItem {
  type: MediaItemType;
  url: string;
  caption: string;
}

export interface Artifact {
  contentType: ArtifactContentType;
  title: string;
  body: string;
  media: MediaItem[];
  metadata: Record<string, unknown>;
}

export function createEmptyArtifact(title: string): Artifact {
  return {
    contentType: 'markdown',
    title,
    body: '',
    media: [],
    metadata: {},
  };
}
