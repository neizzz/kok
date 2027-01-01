import { Readable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import type { AssetUseCases } from '../../../application/useCases/assets.js';
import { presentAsset } from '../presenters.js';
import {
  createAssetSchema,
  listAssetsQuerySchema,
  mergePersonaAssetSchema,
  toCreateAssetInput,
  toMergePersonaInput,
  updateAssetSchema,
} from '../schemas.js';

export interface AssetRoutesDeps {
  assets: AssetUseCases;
}

function parseByteRange(
  rangeHeader: string | undefined,
): { start: number; end?: number } | undefined {
  if (!rangeHeader) return undefined;
  const match = rangeHeader.match(/^bytes=(\d+)-(\d*)$/i);
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : undefined;
  if (!Number.isFinite(start) || start < 0) return undefined;
  if (end !== undefined && (!Number.isFinite(end) || end < start)) return undefined;
  return { start, end };
}

export function registerAssetRoutes(app: FastifyInstance, deps: AssetRoutesDeps): void {
  app.get('/api/assets', async (request) => {
    const query = listAssetsQuerySchema.parse(request.query);
    const items = await deps.assets.listAssets({
      projectKey: query.project_key,
      kind: query.kind,
      limit: query.limit,
    });
    return items.map(presentAsset);
  });

  app.post('/api/assets', async (request, reply) => {
    const body = createAssetSchema.parse(request.body);
    const asset = await deps.assets.createAsset(toCreateAssetInput(body));
    return reply.status(201).send(presentAsset(asset));
  });

  app.get<{ Params: { assetId: string; fileName: string } }>(
    '/api/assets/files/:assetId/:fileName',
    async (request, reply) => {
      const storageKey = `${request.params.assetId}/${request.params.fileName}`;
      const rawRange = Array.isArray(request.headers.range)
        ? request.headers.range[0]
        : request.headers.range;
      const requestedRange = parseByteRange(rawRange);

      const file = await deps.assets.readAssetFile(storageKey, requestedRange);
      if (!file) {
        return reply.status(404).send({ detail: 'Asset file not found' });
      }

      const contentLength = Math.max(0, file.end - file.start + 1);
      reply.header('Content-Type', file.contentType);
      reply.header('Accept-Ranges', 'bytes');
      reply.header('Cache-Control', 'private, max-age=31536000, immutable');
      reply.header('Content-Length', String(contentLength));

      if (requestedRange && file.totalSize > 0) {
        reply.status(206);
        reply.header('Content-Range', `bytes ${file.start}-${file.end}/${file.totalSize}`);
      }

      return reply.send(Readable.from(file.stream));
    },
  );

  app.get<{ Params: { assetId: string } }>('/api/assets/:assetId', async (request) => {
    const asset = await deps.assets.getAsset(request.params.assetId);
    return presentAsset(asset);
  });

  app.patch<{ Params: { assetId: string } }>('/api/assets/:assetId', async (request) => {
    const body = updateAssetSchema.parse(request.body);
    const asset = await deps.assets.updateAsset(request.params.assetId, {
      name: body.name,
      description: body.description,
      tags: body.tags,
      projectKey: body.project_key,
      clearPersonaSlots: body.clear_persona_slots,
      promptContent: body.prompt_content,
    });
    return presentAsset(asset);
  });

  app.post<{ Params: { assetId: string } }>(
    '/api/assets/:assetId/merge-persona',
    async (request) => {
      const body = mergePersonaAssetSchema.parse(request.body);
      const asset = await deps.assets.mergePersona(
        request.params.assetId,
        toMergePersonaInput(body),
      );
      return presentAsset(asset);
    },
  );

  app.delete<{ Params: { assetId: string } }>(
    '/api/assets/:assetId',
    async (request, reply) => {
      await deps.assets.deleteAsset(request.params.assetId);
      return reply.status(204).send();
    },
  );
}
