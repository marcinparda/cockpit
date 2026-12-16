import { lazy } from 'react';

/**
 * Route pages, one chunk each. Render them inside a `Suspense` boundary.
 * Lazy-loaded here with relative imports: a dynamic `import()` of the lib's
 * own alias would break `@nx/enforce-module-boundaries` and pull the barrel
 * into one chunk.
 */
export const TodayPage = lazy(() =>
  import('./TodayPage').then((m) => ({ default: m.TodayPage })),
);
export const HabitsPage = lazy(() =>
  import('./HabitsPage').then((m) => ({ default: m.HabitsPage })),
);
export const HabitDetailPage = lazy(() =>
  import('./HabitDetailPage').then((m) => ({ default: m.HabitDetailPage })),
);
export const ReportPage = lazy(() =>
  import('./ReportPage').then((m) => ({ default: m.ReportPage })),
);
export const SettingsPage = lazy(() =>
  import('./SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
export const FreezesPage = lazy(() =>
  import('./FreezesPage').then((m) => ({ default: m.FreezesPage })),
);
export const FreezeWizardPage = lazy(() =>
  import('./FreezeWizardPage').then((m) => ({ default: m.FreezeWizardPage })),
);
