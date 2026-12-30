import type {
  AssetFileStorage,
  AssetRepository,
  ListAssetsFilter,
  MirrorMediaRequest,
  StoredFileBinary,
} from '../../application/ports/assets.js';
import type { ContentAsset, StoredMediaFile } from '../../domain/entities/asset.js';

export class InMemoryAssetRepository implements AssetRepository {
  private readonly items = new Map<string, ContentAsset>();

  async list(filter: ListAssetsFilter): Promise<ContentAsset[]> {
    return Array.from(this.items.values())
      .filter((asset) => {
        if (filter.projectKey && asset.projectKey !== filter.projectKey) return false;
        if (filter.kind && asset.kind !== filter.kind) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, filter.limit);
  }

  async findById(id: string): Promise<ContentAsset | null> {
    return this.items.get(id) ?? null;
  }

  async insert(asset: ContentAsset): Promise<void> {
    this.items.set(asset.id, asset);
  }

  async update(asset: ContentAsset): Promise<void> {
    this.items.set(asset.id, asset);
  }

  async delete(id: string): Promise<void> {
    this.items.delete(id);
  }
}

export class InMemoryAssetFileStorage implements AssetFileStorage {
  private readonly files = new Map<
    string,
    { bytes: Uint8Array; contentType: string; fileName: string }
  >();
  public failMirrorForUrls = new Set<string>();

  async mirrorFromUrl(request: MirrorMediaRequest): Promise<StoredMediaFile> {
    if (this.failMirrorForUrls.has(request.sourceUrl)) {
      return {
        url: request.sourceUrl,
        originalUrl: request.sourceUrl,
        storageKey: null,
        mimeType: request.fallbackMime ?? null,
        sizeBytes: null,
        label: request.label ?? null,
        mirrored: false,
        mirrorError: 'Simulated fetch failure',
      };
    }

    const rawName = request.sourceUrl.split('/').pop()?.split('?')[0] || 'asset.bin';
    const fileName = `${request.slot}-${rawName}`;
    const storageKey = `${request.assetId}/${fileName}`;
    const bytes = new TextEncoder().encode(`mirrored:${request.sourceUrl}`);
    const contentType = request.fallbackMime ?? 'application/octet-stream';
    this.files.set(storageKey, { bytes, contentType, fileName });

    return {
      url: `/api/assets/files/${storageKey}`,
      originalUrl: request.sourceUrl,
      storageKey,
      mimeType: contentType,
      sizeBytes: bytes.byteLength,
      label: request.label ?? null,
      mirrored: true,
      mirrorError: null,
    };
  }

  async readFile(
    storageKey: string,
    range?: { start: number; end?: number },
  ): Promise<StoredFileBinary | null> {
    const entry = this.files.get(storageKey);
    if (!entry) return null;
    const totalSize = entry.bytes.byteLength;
    const start = Math.max(0, Math.min(range?.start ?? 0, Math.max(0, totalSize - 1)));
    const end = Math.max(start, Math.min(range?.end ?? totalSize - 1, Math.max(0, totalSize - 1)));
    const slice = entry.bytes.slice(start, end + 1);
    return {
      stream: (async function* () {
        yield slice;
      })(),
      contentType: entry.contentType,
      totalSize,
      start,
      end,
      fileName: entry.fileName,
    };
  }

  async deleteFile(storageKey: string): Promise<void> {
    this.files.delete(storageKey);
  }

  async deleteAssetDirectory(assetId: string): Promise<void> {
    for (const key of Array.from(this.files.keys())) {
      if (key.startsWith(`${assetId}/`)) {
        this.files.delete(key);
      }
    }
  }
}
