import { lazy, Suspense, type ComponentProps } from 'react';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';

const ValueLineChart = lazy(() =>
  import('./ValueLineChart').then((m) => ({ default: m.ValueLineChart })),
);

/** `ValueLineChart` loaded on demand: recharts stays out of the main chunk. */
export function LazyValueLineChart(
  props: ComponentProps<typeof ValueLineChart>,
) {
  return (
    <Suspense fallback={<LoadingFallback className="h-[200px]" />}>
      <ValueLineChart {...props} />
    </Suspense>
  );
}
