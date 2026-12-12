/// <reference types='vitest' />
import { defineConfig } from 'vite';
import * as path from 'path';
import tsconfigPaths from 'vite-tsconfig-paths';

// Build-time code only (it runs in React Router loaders during prerender), so no library build
// and a Node test environment.
export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../../node_modules/.vite/libs/parda-me/data-access',
  plugins: [
    tsconfigPaths({
      projects: [path.resolve(__dirname, '../../../tsconfig.base.json')],
    }),
  ],
  test: {
    name: 'parda-me-data-access',
    watch: false,
    globals: true,
    environment: 'node',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    // The Mermaid tests start a headless Chromium.
    testTimeout: 60_000,
    coverage: {
      reportsDirectory: '../../../coverage/libs/parda-me/data-access',
      provider: 'v8' as const,
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/index.ts'],
      reporter: ['text-summary', 'lcov'],
    },
  },
}));
