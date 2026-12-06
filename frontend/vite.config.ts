import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Backend rozlišuje portál podle hlavičky Host, proto changeOrigin.
const backend = process.env.PORTAL_BACKEND_URL ?? 'http://portal.proto.localhost:3000';
const proxy = { target: backend, changeOrigin: true };

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': proxy, '/auth': proxy },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Formát časů se ověřuje v místním čase uživatele, ne v UTC stroje.
    env: { TZ: 'Europe/Prague' },
    restoreMocks: true,
    unstubGlobals: true,
  },
});
