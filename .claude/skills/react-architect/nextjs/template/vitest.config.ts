import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // server-only throws outside the react-server condition; tests import server modules directly.
      'server-only': fileURLToPath(new URL('./src/shared/testing/empty-module.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    env: {
      UPSTREAM_API_URL: 'https://upstream.test',
      SESSION_SECRET: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.*', 'src/**/testing/**', 'src/shared/ui/**', 'src/app/**/page.tsx', 'src/**/*.d.ts'],
      thresholds: { lines: 80, branches: 75 },
    },
  },
});
