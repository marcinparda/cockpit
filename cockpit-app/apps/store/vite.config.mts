/// <reference types='vitest' />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'path';
import tsconfigPaths from 'vite-tsconfig-paths';
import tailwindcss from '@tailwindcss/vite';
import { manualChunks } from '../../vite.manual-chunks.mjs';

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/apps/store',
  server: {
    port: 4205,
    host: 'localhost',
  },
  preview: {
    port: 4305,
    host: 'localhost',
  },
  plugins: [
    react(),
    tsconfigPaths({
      projects: [path.resolve(__dirname, '../../tsconfig.base.json')],
    }),
    tailwindcss(),
  ],
  build: {
    outDir: '../../dist/apps/store',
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
    passWithNoTests: true,
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/apps/store',
      provider: 'v8' as const,
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/app/providers.tsx'],
      reporter: ['text-summary', 'lcov'],
    },
    setupFiles: './setupTests.ts',
  },
}));
