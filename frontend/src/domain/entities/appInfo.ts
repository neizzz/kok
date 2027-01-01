export type DisplayMode = 'fullscreen' | 'standalone' | 'minimal-ui' | 'browser';

export interface AppVersionInfo {
  version: string;
  commitSha: string;
  buildTime: string;
}

export function isStandaloneDisplayMode(mode: DisplayMode): boolean {
  return mode === 'fullscreen' || mode === 'standalone';
}

export function getDisplayModeLabel(mode: DisplayMode): string {
  switch (mode) {
    case 'fullscreen':
      return '전체 화면 앱 (PWA)';
    case 'standalone':
      return '독립 실행 앱 (PWA)';
    case 'minimal-ui':
      return '최소 UI 앱 (PWA)';
    case 'browser':
      return '웹 브라우저';
  }
}

export function formatVersionLabel(info: AppVersionInfo): string {
  const cleanVersion = info.version.trim().replace(/^v/i, '') || '0.0.0';
  const sha = info.commitSha.trim();
  return sha ? `v${cleanVersion} (${sha})` : `v${cleanVersion}`;
}

/** 서버 index.html이 참조하는 엔트리 JS 해시(index-XXXX.js)를 추출한다. */
export function extractEntryAssetHash(html: string): string | null {
  return html.match(/assets\/(index-[A-Za-z0-9_-]+\.js)/)?.[1] ?? null;
}

/** 현재 실행 중인 문서의 script src 목록에서 엔트리 JS 해시를 추출한다. */
export function extractRunningAssetHash(scriptSrcs: string[]): string | null {
  for (const src of scriptSrcs) {
    const hash = src.match(/assets\/(index-[A-Za-z0-9_-]+\.js)/)?.[1];
    if (hash) return hash;
  }
  return null;
}

/** 양쪽 해시를 모두 해석할 수 있고 다르면 오래된 빌드로 본다 (해석 실패는 최신으로 간주). */
export function isStaleBuild(params: {
  remoteHash: string | null;
  currentHash: string | null;
}): boolean {
  return Boolean(params.remoteHash && params.currentHash && params.remoteHash !== params.currentHash);
}

/**
 * 버전 프로브가 볼 index.html 주소. base 가 무엇이든 **자기 화면의** HTML 을 비교해야 하니
 * 절대 경로로 고정하지 않는다 (다른 화면의 HTML 을 대조하면 항상 오답이 된다).
 */
export function buildVersionProbeUrl(baseUrl: string): string {
  let base = baseUrl.trim() || '/';
  if (!base.startsWith('/')) base = `/${base}`;
  if (!base.endsWith('/')) base = `${base}/`;
  return `${base}index.html`;
}

/**
 * 프로브가 의미 있는지. 빌드 산출물(해시 엔트리 번들)이 실제로 돌아가는 지점에서만 성립한다.
 * 개발 서버(vite)·해시 없는 문서에서는 비교 대상이 없어 '최신입니다' 가 항상 거짓말이 된다.
 */
export function canProbeVersion(params: { isDev: boolean; currentHash: string | null }): boolean {
  return !params.isDev && Boolean(params.currentHash);
}

export function formatBuildTime(isoString: string): string {
  const trimmed = isoString.trim();
  if (!trimmed) return '';
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}
