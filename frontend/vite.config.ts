import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1000 },
  plugins: [
    react(),
    {
      name: 'dev-refresh-csp',
      apply: 'serve',
      transformIndexHtml(html) {
        return html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'");
      },
    },
  ],
  server: {
    fs: { allow: ['.', '../api/src'] },
    proxy: Object.fromEntries(['/catalog', '/images', '/files', '/ygg'].map((path) => [path, 'http://127.0.0.1:3000'])),
  },
});
