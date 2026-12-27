/// <reference types='vitest' />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'path';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../../node_modules/.vite/libs/meeple/data-access',
  plugins: [
    react(),
    tsconfigPaths({
      projects: [path.resolve(__dirname, '../../../tsconfig.base.json')],
    }),
  ],
  // Configuration for building your library.
  // See: https://vitejs.dev/guide/build.html#library-mode
  build: {
    outDir: '../../../dist/libs/meeple/data-access',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
    lib: {
      // Could also be a dictionary or array of multiple entry points.
      entry: 'src/index.ts',
      name: 'meeple-data-access',
      fileName: 'index',
      // Change this to the formats you want to support.
      // Don't forget to update your package.json as well.
      formats: ['es' as const],
    },
    rollupOptions: {
      // External packages that should not be bundled into your library.
      external: ['react', 'react-dom', 'react/jsx-runtime'],
    },
  },
  test: {
    name: 'meeple-data-access',
    watch: false,
    // Thin hooks over fetcher, covered via the feature tests; nothing here has a test of its own.
    passWithNoTests: true,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../../coverage/libs/meeple/data-access',
      provider: 'v8' as const,
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/index.ts',
        'src/testing.ts',
        // Thin TanStack Query wrappers over fetcher, covered via feature tests
        'src/lib/hooks/**',
        'src/lib/endpoints.ts',
        // Thin fetch of a binary body, covered via the journey tests
        'src/lib/audio.ts',
        'src/lib/schemas.ts',
        'src/lib/mocks/**',
      ],
      reporter: ['text-summary', 'lcov'],
    },
    setupFiles: './setupTests.ts',
  },
}));
