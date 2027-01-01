import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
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

const appVersion = readPackageVersion();
const commitSha = resolveCommitSha();
const buildTime = new Date().toISOString();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_COMMIT_SHA__: JSON.stringify(commitSha),
    __APP_BUILD_TIME__: JSON.stringify(buildTime),
  },
  server: {
    port: 24100,
    host: true,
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
