import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    env: { VITE_API_URL: 'http://localhost:8080/api' },
    // nuqs's React Router adapter must resolve the same react-router build (dev/prod conditions) as the app,
    // otherwise its useNavigate() sees no router context.
    server: { deps: { inline: ['nuqs'] } },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.*', 'src/**/testing/**', 'src/shared/ui/**', 'src/app/main.tsx', 'src/**/*.d.ts'],
      thresholds: { lines: 80, branches: 75 },
    },
  },
});
