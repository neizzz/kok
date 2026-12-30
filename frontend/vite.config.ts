import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function readPackageVersion(): string {
  const pkgPath = new URL('./package.json', import.meta.url);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as { version?: string };
  return pkg.version ?? '0.0.0';
}

function resolveCommitSha(): string {
  const fromEnv = process.env.VITE_APP_COMMIT?.trim();
  if (fromEnv) return fromEnv.slice(0, 12);
  try {
    return execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

function stampServiceWorkerPlugin(cacheVersion: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'kok-stamp-service-worker',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = path.join(outDir, 'sw.js');
      if (!existsSync(swPath)) return;
      const content = readFileSync(swPath, 'utf-8');
      writeFileSync(swPath, content.replaceAll('__SW_CACHE_VERSION__', cacheVersion), 'utf-8');
    },
  };
}

const appVersion = readPackageVersion();
const commitSha = resolveCommitSha();
const buildTime = new Date().toISOString();
const swCacheVersion = [
  appVersion,
  commitSha || buildTime.slice(0, 16).replace(/[^0-9]/g, ''),
]
  .filter(Boolean)
  .join('-');

const tunnelBase = process.env.VITE_DEV_BASE?.trim();

export default defineConfig({
  base: tunnelBase ?? '/',
  plugins: [react(), tailwindcss(), stampServiceWorkerPlugin(swCacheVersion)],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_COMMIT_SHA__: JSON.stringify(commitSha),
    __APP_BUILD_TIME__: JSON.stringify(buildTime),
  },
  server: {
    port: 24100,
    host: true,
    ...(tunnelBase
      ? {
          allowedHosts: ['kok.cchsv.me'],
          hmr: { protocol: 'wss', host: 'kok.cchsv.me', clientPort: 443 },
        }
      : {}),
    proxy: {
      '/api': {
        target: 'http://localhost:24200',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:24200',
        changeOrigin: true,
      },
      '/vrm-files': {
        target: 'http://127.0.0.1:8190',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/vrm-files/, '/files'),
      },
    },
  },
});
