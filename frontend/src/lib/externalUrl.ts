export function resolveBrowserUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const isLocalTarget =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
    const isRemoteViewer =
      Boolean(currentHost) && currentHost !== 'localhost' && currentHost !== '127.0.0.1';

    if (isLocalTarget && isRemoteViewer) {
      parsed.hostname = currentHost;
      return parsed.toString();
    }
  } catch {
    // Keep original string if not a valid absolute URL
  }
  return rawUrl;
}
