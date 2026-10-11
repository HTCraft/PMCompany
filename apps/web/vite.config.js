import { defineConfig } from 'vite';
import { resolve } from 'path';
import { readdirSync, existsSync } from 'fs';

// Собираем все HTML из корня apps/web
const rootHtml = readdirSync(__dirname).filter((f) => f.endsWith('.html'));

// Собираем HTML из admin/
const adminDir = resolve(__dirname, 'admin');
const adminHtml = existsSync(adminDir)
  ? readdirSync(adminDir).filter((f) => f.endsWith('.html')).map((f) => `admin/${f}`)
  : [];

// Формируем input для Rollup: { 'login': '/path/login.html', 'admin/roles': '/path/admin/roles.html' }
const input = {};
[...rootHtml, ...adminHtml].forEach((file) => {
  const key = file.replace('.html', '');
  input[key] = resolve(__dirname, file);
});

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3500', changeOrigin: true },
      '/uploads': { target: 'http://localhost:3500', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:3500', changeOrigin: true, ws: true },
    },
  },
  optimizeDeps: {
    force: true,
  },
  build: {
    rollupOptions: {
      input,
    },
  },
});
