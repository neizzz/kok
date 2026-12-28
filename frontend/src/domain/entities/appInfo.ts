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
