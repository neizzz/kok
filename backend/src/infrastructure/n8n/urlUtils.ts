function effectivePort(url: URL): string {
  if (url.port) return url.port;
  return url.protocol === 'https:' ? '443' : '80';
}

/**
 * Rewrites relative webhook paths or browser-facing n8n public/localhost URLs
 * into backend-reachable n8nBaseUrl (essential for Docker Compose Wait resumeUrl).
 * External non-matching URLs are returned unchanged.
 */
export function normalizeN8nUrl(
  targetUrl: string,
  n8nBaseUrl: string,
  n8nPublicUrl: string,
): string {
  const raw = targetUrl.trim();
  const base = n8nBaseUrl.replace(/\/+$/, '');
  const pub = n8nPublicUrl.replace(/\/+$/, '');

  if (!raw) {
    throw new Error('Target URL must not be empty');
  }
  if (raw.startsWith('/')) {
    return `${base}${raw}`;
  }
  if (!raw.includes('://')) {
    return `${base}/${raw.replace(/^\/+/, '')}`;
  }

  const parsedTarget = new URL(raw);
  const parsedBase = new URL(base);
  const parsedPublic = new URL(pub);

  const publicHosts = new Set<string>([parsedPublic.hostname]);
  if (parsedPublic.hostname === 'localhost' || parsedPublic.hostname === '127.0.0.1') {
    publicHosts.add('localhost');
    publicHosts.add('127.0.0.1');
  }

  const samePort = effectivePort(parsedTarget) === effectivePort(parsedPublic);
  if (publicHosts.has(parsedTarget.hostname) && samePort) {
    const rewritten = new URL(
      parsedTarget.pathname + parsedTarget.search + parsedTarget.hash,
      parsedBase,
    );
    return rewritten.toString();
  }

  return raw;
}
