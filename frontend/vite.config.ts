import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@core': path.resolve(__dirname, '../shared/furniture-core/src'),
    },
  },
  server: {
    port: 5173,
    // El motor compartido vive fuera de frontend/: sin esto el dev server responde 403.
    fs: { allow: [path.resolve(__dirname), path.resolve(__dirname, '../shared')] },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
});
