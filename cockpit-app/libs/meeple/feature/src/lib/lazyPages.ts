import { lazy } from 'react';

/**
 * Route pages, one chunk each. Render them inside a `Suspense` boundary.
 * Lazy-loaded here with relative imports: a dynamic `import()` of the lib's
 * own alias would break `@nx/enforce-module-boundaries` and pull the barrel
 * into one chunk.
 */
export const HomePage = lazy(() =>
  import('./HomePage').then((m) => ({ default: m.HomePage })),
);
export const SettingsPage = lazy(() =>
  import('./SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
export const TurnTimerPage = lazy(() =>
  import('./TurnTimerPage').then((m) => ({ default: m.TurnTimerPage })),
);
export const SpyPage = lazy(() =>
  import('./SpyPage').then((m) => ({ default: m.SpyPage })),
);
export const DicePage = lazy(() =>
  import('./DicePage').then((m) => ({ default: m.DicePage })),
);
export const NarratorPage = lazy(() =>
  import('./NarratorPage').then((m) => ({ default: m.NarratorPage })),
);
