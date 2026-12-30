import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  AssetFileStorage,
  MirrorMediaRequest,
  StoredFileBinary,
} from '../../application/ports/assets.js';
import type { StoredMediaFile } from '../../domain/entities/asset.js';

const MAX_MIRROR_BYTES = 150 * 1024 * 1024;
const MIRROR_TIMEOUT_MS = 60_000;

const EXT_TO_MIME: Record<string, string> = {
  '.vrm': 'model/gltf-binary',
  '.vrma': 'model/gltf-binary',
  '.glb': 'model/gltf-binary',
  '.bvh': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const MIME_TO_EXT: Record<string, string> = {
  'model/gltf-binary': '.vrm',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/json': '.json',
};

function sanitizeSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 96) || 'file';
}

function guessMimeFromFilename(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return EXT_TO_MIME[ext] ?? 'application/octet-stream';
}

function extractFilenameFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl, 'http://local.invalid');
    const base = path.posix.basename(parsed.pathname);
    return base && base !== '/' ? decodeURIComponent(base) : 'asset.bin';
  } catch {
    return 'asset.bin';
  }
}

function isSafeStorageKey(storageKey: string): boolean {
  const parts = storageKey.split('/');
  if (parts.length !== 2) return false;
  const [dir, file] = parts;
  if (!dir || !file) return false;
  if (dir === '.' || dir === '..' || file === '.' || file === '..') return false;
  if (dir.includes('..') || file.includes('..')) return false;
  return /^[a-zA-Z0-9_-]+$/.test(dir) && /^[a-zA-Z0-9._-]+$/.test(file);
}

export interface LocalAssetFileStorageOptions {
  baseDir: string;
  vrmFilesBaseUrls?: string[];
  fetchImpl?: typeof fetch;
}

export class LocalAssetFileStorage implements AssetFileStorage {
  private readonly baseDir: string;
  private readonly vrmFilesBaseUrls: string[];
  private readonly fetchImpl: typeof fetch;

  constructor(options: LocalAssetFileStorageOptions) {
    this.baseDir = path.resolve(options.baseDir);
    this.vrmFilesBaseUrls = (options.vrmFilesBaseUrls ?? [])
      .map((u) => u.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private resolveCandidateFetchUrls(sourceUrl: string): string[] {
    const trimmed = sourceUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return [trimmed];
    }
    if (trimmed.startsWith('/vrm-files/')) {
      const rel = trimmed.slice('/vrm-files/'.length);
      return this.vrmFilesBaseUrls.map((base) => `${base}/${rel}`);
    }
    return [];
  }

  async mirrorFromUrl(request: MirrorMediaRequest): Promise<StoredMediaFile> {
    const sourceUrl = request.sourceUrl.trim();
    const label = request.label ?? null;
    const fallbackMime = request.fallbackMime ?? null;

    // Already mirrored into Kok's own asset file storage
    const existingMatch = sourceUrl.match(/^\/api\/assets\/files\/([a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+)$/);
    if (existingMatch && existingMatch[1] && isSafeStorageKey(existingMatch[1])) {
      const existingKey = existingMatch[1];
      const existingPath = path.join(this.baseDir, existingKey);
      try {
        const st = await stat(existingPath);
        if (st.isFile()) {
          return {
            url: sourceUrl,
            originalUrl: sourceUrl,
            storageKey: existingKey,
            mimeType: fallbackMime ?? guessMimeFromFilename(existingKey),
            sizeBytes: st.size,
            label,
            mirrored: true,
            mirrorError: null,
          };
        }
      } catch {
        // Fall through to normal fallback if missing on disk
      }
    }

    const candidates = this.resolveCandidateFetchUrls(sourceUrl);
    if (candidates.length === 0) {
      return {
        url: sourceUrl,
        originalUrl: sourceUrl,
        storageKey: null,
        mimeType: fallbackMime ?? guessMimeFromFilename(extractFilenameFromUrl(sourceUrl)),
        sizeBytes: null,
        label,
        mirrored: false,
        mirrorError: '복제 가능한 원본 URL 형식이 아니어서 원본 링크로 보관했습니다.',
      };
    }

    let lastError = '파일 다운로드에 실패했습니다.';
    for (const candidateUrl of candidates) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), MIRROR_TIMEOUT_MS);
      try {
        const response = await this.fetchImpl(candidateUrl, { signal: controller.signal });
        if (!response.ok) {
          lastError = `원본 서버 응답 오류 (HTTP ${response.status})`;
          continue;
        }

        const contentLengthHeader = response.headers.get('content-length');
        if (contentLengthHeader && Number(contentLengthHeader) > MAX_MIRROR_BYTES) {
          lastError = '파일 크기가 제한(150MB)을 초과하여 원본 링크로 보관했습니다.';
          break;
        }

        const arrayBuf = await response.arrayBuffer();
        if (arrayBuf.byteLength > MAX_MIRROR_BYTES) {
          lastError = '파일 크기가 제한(150MB)을 초과하여 원본 링크로 보관했습니다.';
          break;
        }
        if (arrayBuf.byteLength === 0) {
          lastError = '빈 파일이어서 원본 링크로 보관했습니다.';
          continue;
        }

        const rawName = extractFilenameFromUrl(sourceUrl);
        const headerMime = response.headers.get('content-type')?.split(';')[0]?.trim() || null;
        let ext = path.extname(rawName).toLowerCase();
        if (!ext && headerMime && MIME_TO_EXT[headerMime]) {
          ext = MIME_TO_EXT[headerMime];
        }
        const baseName = sanitizeSegment(path.basename(rawName, path.extname(rawName)));
        const safeSlot = sanitizeSegment(request.slot);
        const safeAssetId = sanitizeSegment(request.assetId);
        const fileName = sanitizeSegment(`${safeSlot}-${baseName}${ext}`);
        const storageKey = `${safeAssetId}/${fileName}`;

        const assetDir = path.join(this.baseDir, safeAssetId);
        await mkdir(assetDir, { recursive: true });
        await writeFile(path.join(this.baseDir, storageKey), Buffer.from(arrayBuf));

        const resolvedMime =
          (ext && EXT_TO_MIME[ext]) ||
          fallbackMime ||
          headerMime ||
          'application/octet-stream';

        return {
          url: `/api/assets/files/${storageKey}`,
          originalUrl: sourceUrl,
          storageKey,
          mimeType: resolvedMime,
          sizeBytes: arrayBuf.byteLength,
          label,
          mirrored: true,
          mirrorError: null,
        };
      } catch (err) {
        lastError = err instanceof Error ? err.message : '파일 복제 중 오류가 발생했습니다.';
      } finally {
        clearTimeout(timeout);
      }
    }

    return {
      url: sourceUrl,
      originalUrl: sourceUrl,
      storageKey: null,
      mimeType: fallbackMime ?? guessMimeFromFilename(extractFilenameFromUrl(sourceUrl)),
      sizeBytes: null,
      label,
      mirrored: false,
      mirrorError: lastError,
    };
  }

  async readFile(
    storageKey: string,
    range?: { start: number; end?: number },
  ): Promise<StoredFileBinary | null> {
    if (!isSafeStorageKey(storageKey)) {
      return null;
    }

    const fullPath = path.join(this.baseDir, storageKey);
    const resolved = path.resolve(fullPath);
    if (!resolved.startsWith(`${this.baseDir}${path.sep}`)) {
      return null;
    }

    try {
      const info = await stat(resolved);
      if (!info.isFile()) return null;

      const totalSize = info.size;
      const start = Math.max(0, Math.min(range?.start ?? 0, Math.max(0, totalSize - 1)));
      const end = Math.max(
        start,
        Math.min(range?.end ?? totalSize - 1, Math.max(0, totalSize - 1)),
      );

      const stream = createReadStream(resolved, { start, end });
      const fileName = path.basename(resolved);
      return {
        stream,
        contentType: guessMimeFromFilename(fileName),
        totalSize,
        start,
        end,
        fileName,
      };
    } catch {
      return null;
    }
  }

  async deleteFile(storageKey: string): Promise<void> {
    if (!isSafeStorageKey(storageKey)) return;
    const resolved = path.resolve(path.join(this.baseDir, storageKey));
    if (!resolved.startsWith(`${this.baseDir}${path.sep}`)) return;
    await rm(resolved, { force: true }).catch(() => undefined);
  }

  async deleteAssetDirectory(assetId: string): Promise<void> {
    const safeAssetId = sanitizeSegment(assetId);
    const resolved = path.resolve(path.join(this.baseDir, safeAssetId));
    if (!resolved.startsWith(`${this.baseDir}${path.sep}`)) return;
    await rm(resolved, { recursive: true, force: true }).catch(() => undefined);
  }
}
