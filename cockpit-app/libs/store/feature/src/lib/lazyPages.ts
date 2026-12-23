import { lazy } from 'react';

/**
 * Route pages, one chunk each. Render them inside a `Suspense` boundary.
 * Lazy-loaded here with a relative import: a dynamic `import()` of the lib's
 * own alias would break `@nx/enforce-module-boundaries` and pull the barrel
 * into one chunk.
 */
export const StoreBrowserPage = lazy(() =>
  import('./StoreBrowserPage').then((m) => ({ default: m.StoreBrowserPage })),
);
