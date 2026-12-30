/// <reference types='vitest' />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'path';
import tsconfigPaths from 'vite-tsconfig-paths';
import tailwindcss from '@tailwindcss/vite';
import { manualChunks } from '../../vite.manual-chunks.mjs';
import { serviceWorkerPlugin } from './pwa.mjs';

export default defineConfig(({ command }) => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/apps/meeple',
  server: {
    port: 4209,
    host: 'localhost',
  },
  preview: {
    port: 4309,
    host: 'localhost',
  },
  plugins: [
    react(),
    tsconfigPaths({
      projects: [path.resolve(__dirname, '../../tsconfig.base.json')],
    }),
    tailwindcss(),
    serviceWorkerPlugin(),
  ],
  define: {
    // The build has a service worker (`pwa.mts`), the dev server doesn't.
    __HAS_SERVICE_WORKER__: JSON.stringify(command === 'build'),
    // Shown in Settings; the deploy builds on the commit it ships.
    __APP_VERSION__: JSON.stringify(
      process.env['GITHUB_SHA']?.slice(0, 7) ?? 'dev',
    ),
  },
  build: {
    outDir: '../../dist/apps/meeple',
    emptyOutDir: true,
    reportCompressedSize: true,
    // No `sourceMappingURL` in the bundles; nginx never serves `*.map`. Alloy reads the maps from the deploy.
    sourcemap: 'hidden' as const,
    rollupOptions: { output: { manualChunks } },
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  test: {
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/apps/meeple',
      provider: 'v8' as const,
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/app/router.tsx'],
      reporter: ['text-summary', 'lcov'],
    },
    setupFiles: './setupTests.ts',
  },
}));
