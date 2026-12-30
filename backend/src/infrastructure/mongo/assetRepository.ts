import type { Collection, Db } from 'mongodb';
import type { AssetRepository, ListAssetsFilter } from '../../application/ports/assets.js';
import {
  ContentAsset,
  type AssetKind,
  type ContentAssetData,
} from '../../domain/entities/asset.js';

interface ContentAssetDoc {
  _id: string;
  project_key: string;
  kind: AssetKind;
  name: string;
  description: string;
  tags: string[];
  thumbnail_url: string | null;
  source_job_ids: string[];
  data: ContentAssetData;
  created_at: Date;
  updated_at: Date;
}

function toDoc(asset: ContentAsset): ContentAssetDoc {
  return {
    _id: asset.id,
    project_key: asset.projectKey,
    kind: asset.kind,
    name: asset.name,
    description: asset.description,
    tags: asset.tags,
    thumbnail_url: asset.thumbnailUrl,
    source_job_ids: asset.sourceJobIds,
    data: asset.data,
    created_at: asset.createdAt,
    updated_at: asset.updatedAt,
  };
}

function fromDoc(doc: ContentAssetDoc): ContentAsset {
  return new ContentAsset({
    id: String(doc._id),
    projectKey: doc.project_key,
    kind: doc.kind,
    name: doc.name,
    description: doc.description ?? '',
    tags: doc.tags ?? [],
    thumbnailUrl: doc.thumbnail_url ?? null,
    sourceJobIds: doc.source_job_ids ?? [],
    data: doc.data ?? {},
    createdAt: new Date(doc.created_at),
    updatedAt: new Date(doc.updated_at),
  });
}

export class MongoAssetRepository implements AssetRepository {
  private readonly col: Collection<ContentAssetDoc>;

  constructor(db: Db) {
    this.col = db.collection<ContentAssetDoc>('content_assets');
  }

  async list(filter: ListAssetsFilter): Promise<ContentAsset[]> {
    const query: Record<string, unknown> = {};
    if (filter.projectKey) query.project_key = filter.projectKey;
    if (filter.kind) query.kind = filter.kind;

    const docs = await this.col
      .find(query)
      .sort({ updated_at: -1 })
      .limit(filter.limit)
      .toArray();
    return docs.map(fromDoc);
  }

  async findById(id: string): Promise<ContentAsset | null> {
    const doc = await this.col.findOne({ _id: id });
    return doc ? fromDoc(doc) : null;
  }

  async insert(asset: ContentAsset): Promise<void> {
    await this.col.insertOne(toDoc(asset));
  }

  async update(asset: ContentAsset): Promise<void> {
    const { _id, ...rest } = toDoc(asset);
    await this.col.updateOne({ _id }, { $set: rest });
  }

  async delete(id: string): Promise<void> {
    await this.col.deleteOne({ _id: id });
  }
}
