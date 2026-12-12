/// <reference types='vitest' />
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import * as path from 'path';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { manualChunks } from '../../vite.manual-chunks.mjs';
import { contentDir } from './app/content-dir';
import { contentAssets } from './content-assets';

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/apps/parda-me',
  server: {
    port: 4200,
    host: 'localhost',
  },
  plugins: [
    // React Router's plugin builds the app; Vitest runs the specs without it.
    !process.env['VITEST'] && reactRouter(),
    tsconfigPaths({
      projects: [path.resolve(__dirname, '../../tsconfig.base.json')],
    }),
    tailwindcss(),
    contentAssets(contentDir),
  ],
  build: {
    reportCompressedSize: true,
    rollupOptions: { output: { manualChunks } },
  },
  test: {
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: [
      '{app,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
      '*.spec.ts',
    ],
    reporters: ['default'],
    // The first Markdown render loads Shiki's grammars.
    testTimeout: 30_000,
    coverage: {
      reportsDirectory: '../../coverage/apps/parda-me',
      provider: 'v8' as const,
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
      include: ['app/**/*.{ts,tsx}', 'content-assets.ts'],
      // Route table and framework entry: exercised by the build and the journey tests.
      exclude: ['app/routes.ts'],
      reporter: ['text-summary', 'lcov'],
    },
    setupFiles: './setupTests.ts',
  },
}));
