import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
    },
  },
});
