import {
  ASSET_KIND_LABELS,
  summarizeAssetMirrorStatus,
  type AssetKind,
  type ContentAsset,
  type CreateAssetInput,
  type MergePersonaInput,
  type UpdateAssetInput,
} from '../../domain/entities/asset.ts';
import type { AssetGateway } from '../ports/gateways.ts';
import type { NotifierPort } from '../ports/notifier.ts';

export class AssetUseCases {
  private readonly assetGateway: AssetGateway;
  private readonly notifier: NotifierPort;

  constructor(assetGateway: AssetGateway, notifier: NotifierPort) {
    this.assetGateway = assetGateway;
    this.notifier = notifier;
  }

  listAssets(params?: { projectKey?: string; kind?: AssetKind }): Promise<ContentAsset[]> {
    return this.assetGateway.listAssets(params);
  }

  getAsset(assetId: string): Promise<ContentAsset> {
    return this.assetGateway.getAsset(assetId);
  }

  async createAsset(input: CreateAssetInput): Promise<ContentAsset> {
    const created = await this.assetGateway.createAsset(input);
    const mirror = summarizeAssetMirrorStatus(created);
    const kindLabel = ASSET_KIND_LABELS[created.kind].shortLabel;

    if (mirror.fallbackFiles > 0 && mirror.mirroredFiles > 0) {
      this.notifier.info(
        `${kindLabel} '${created.name}' 저장됨 (영구 보관 ${mirror.mirroredFiles}개 · 원본 링크 폴백 ${mirror.fallbackFiles}개)`,
      );
    } else if (mirror.fallbackFiles > 0) {
      this.notifier.info(
        `${kindLabel} '${created.name}' 저장됨 (파일 복제 실패로 원본 링크 ${mirror.fallbackFiles}개 보관)`,
      );
    } else if (mirror.mirroredFiles > 0) {
      this.notifier.success(
        `${kindLabel} '${created.name}' 영구 저장 완료 (파일 ${mirror.mirroredFiles}개 보관)`,
      );
    } else {
      this.notifier.success(`${kindLabel} '${created.name}' 영구 저장 완료`);
    }
    return created;
  }

  async mergePersona(assetId: string, input: MergePersonaInput): Promise<ContentAsset> {
    const merged = await this.assetGateway.mergePersona(assetId, input);
    const mirror = summarizeAssetMirrorStatus(merged);
    if (mirror.fallbackFiles > 0) {
      this.notifier.info(
        `페르소나 '${merged.name}'에 병합 완료 (영구 보관 ${mirror.mirroredFiles}개 · 폴백 ${mirror.fallbackFiles}개)`,
      );
    } else {
      this.notifier.success(`페르소나 '${merged.name}'에 병합 저장했습니다.`);
    }
    return merged;
  }

  async updateAsset(assetId: string, input: UpdateAssetInput): Promise<ContentAsset> {
    const updated = await this.assetGateway.updateAsset(assetId, input);
    this.notifier.success(`'${updated.name}' 에셋을 수정했습니다.`);
    return updated;
  }

  async deleteAsset(assetId: string, assetName?: string): Promise<void> {
    await this.assetGateway.deleteAsset(assetId);
    const label = assetName ? `'${assetName}' 에셋을` : '에셋을';
    this.notifier.info(`${label} 영구 삭제했습니다.`);
  }
}
