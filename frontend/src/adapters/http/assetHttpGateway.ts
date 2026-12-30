import type { AssetGateway } from '../../application/ports/gateways.ts';
import type {
  AssetKind,
  ContentAsset,
  CreateAssetInput,
  MergePersonaInput,
  UpdateAssetInput,
} from '../../domain/entities/asset.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpAssetGateway implements AssetGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  listAssets(params?: { projectKey?: string; kind?: AssetKind }): Promise<ContentAsset[]> {
    const query = new URLSearchParams();
    if (params?.projectKey) query.set('project_key', params.projectKey);
    if (params?.kind) query.set('kind', params.kind);
    const qs = query.toString();
    return this.http.request<ContentAsset[]>(`/api/assets${qs ? `?${qs}` : ''}`);
  }

  getAsset(assetId: string): Promise<ContentAsset> {
    return this.http.request<ContentAsset>(`/api/assets/${assetId}`);
  }

  createAsset(input: CreateAssetInput): Promise<ContentAsset> {
    return this.http.request<ContentAsset>('/api/assets', {
      method: 'POST',
      body: input,
    });
  }

  mergePersona(assetId: string, input: MergePersonaInput): Promise<ContentAsset> {
    return this.http.request<ContentAsset>(`/api/assets/${assetId}/merge-persona`, {
      method: 'POST',
      body: input,
    });
  }

  updateAsset(assetId: string, input: UpdateAssetInput): Promise<ContentAsset> {
    return this.http.request<ContentAsset>(`/api/assets/${assetId}`, {
      method: 'PATCH',
      body: input,
    });
  }

  deleteAsset(assetId: string): Promise<void> {
    return this.http.request<void>(`/api/assets/${assetId}`, {
      method: 'DELETE',
    });
  }
}
