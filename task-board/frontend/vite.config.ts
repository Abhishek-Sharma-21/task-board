import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const proxyTarget = process.env.VITE_PROXY_TARGET ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-big-schedule')) return 'schedule-vendor';
          if (id.includes('ably')) return 'ably-vendor';
          if (id.includes('@dnd-kit')) return 'dnd-vendor';
          if (id.includes('lucide-react')) return 'icons-vendor';
          if (id.includes('zustand')) return 'state-vendor';
          if (
            id.includes('react-dom') ||
            id.includes('react-router') ||
            id.includes('@remix-run') ||
            id.includes('scheduler') ||
            /[\\/]react[\\/]/.test(id)
          ) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: Number(process.env.VITE_PORT ?? 5173),
    proxy: {
      '/api': proxyTarget,
      '/socket.io': { target: proxyTarget, ws: true },
    },
  },
});
