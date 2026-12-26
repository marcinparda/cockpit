import { lazy, Suspense, type ComponentProps } from 'react';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';

const GoalMonthsChart = lazy(() =>
  import('./GoalMonthsChart').then((m) => ({ default: m.GoalMonthsChart })),
);

/** `GoalMonthsChart` loaded on demand: recharts stays out of the main chunk. */
export function LazyGoalMonthsChart(
  props: ComponentProps<typeof GoalMonthsChart>,
) {
  return (
    <Suspense fallback={<LoadingFallback className="h-[220px]" />}>
      <GoalMonthsChart {...props} />
    </Suspense>
  );
}
