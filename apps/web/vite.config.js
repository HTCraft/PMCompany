import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3500',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3500',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:3500',
        changeOrigin: true,
        ws: true,       // ← ключевое для WebSocket
      },
    },
  },
  optimizeDeps: {
    force: true,   // пересобирать зависимости при старте
  },
});
