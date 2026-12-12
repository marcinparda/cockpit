import { lazy, Suspense, type ComponentProps } from 'react';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';

const LineBarChart = lazy(() =>
  import('./LineBarChart').then((m) => ({ default: m.LineBarChart })),
);

/** `LineBarChart` loaded on demand: recharts stays out of the main chunk. */
export function LazyLineBarChart(props: ComponentProps<typeof LineBarChart>) {
  return (
    <Suspense fallback={<LoadingFallback className="h-[200px]" />}>
      <LineBarChart {...props} />
    </Suspense>
  );
}
