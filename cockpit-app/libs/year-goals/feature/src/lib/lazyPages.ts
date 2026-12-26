import { lazy } from 'react';

/**
 * Route pages, one chunk each. Render them inside a `Suspense` boundary.
 * Lazy-loaded here with relative imports: a dynamic `import()` of the lib's
 * own alias would break `@nx/enforce-module-boundaries` and pull the barrel
 * into one chunk.
 */
export const YearPage = lazy(() =>
  import('./YearPage').then((m) => ({ default: m.YearPage })),
);
export const MonthPage = lazy(() =>
  import('./MonthPage').then((m) => ({ default: m.MonthPage })),
);
export const PlanPage = lazy(() =>
  import('./PlanPage').then((m) => ({ default: m.PlanPage })),
);
export const GoalPage = lazy(() =>
  import('./GoalPage').then((m) => ({ default: m.GoalPage })),
);
