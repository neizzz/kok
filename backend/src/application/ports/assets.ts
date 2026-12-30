import type { AssetKind, ContentAsset, StoredMediaFile } from '../../domain/entities/asset.js';

export interface ListAssetsFilter {
  projectKey?: string;
  kind?: AssetKind;
  limit: number;
}

export interface AssetRepository {
  list(filter: ListAssetsFilter): Promise<ContentAsset[]>;
  findById(id: string): Promise<ContentAsset | null>;
  insert(asset: ContentAsset): Promise<void>;
  update(asset: ContentAsset): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface MirrorMediaRequest {
  assetId: string;
  slot: string;
  sourceUrl: string;
  label?: string | null;
  fallbackMime?: string | null;
}

export interface StoredFileBinary {
  stream: AsyncIterable<Uint8Array>;
  contentType: string;
  totalSize: number;
  start: number;
  end: number;
  fileName: string;
}

export interface AssetFileStorage {
  mirrorFromUrl(request: MirrorMediaRequest): Promise<StoredMediaFile>;
  readFile(
    storageKey: string,
    range?: { start: number; end?: number },
  ): Promise<StoredFileBinary | null>;
  deleteFile(storageKey: string): Promise<void>;
  deleteAssetDirectory(assetId: string): Promise<void>;
}
