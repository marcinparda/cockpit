import { lazy, Suspense, type ComponentProps } from 'react';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';

const CVPreview = lazy(() =>
  import('./CVPreview').then((m) => ({ default: m.CVPreview })),
);

/** `CVPreview` loaded on demand: the print and markdown libraries stay out of the main chunk. */
export function LazyCVPreview(props: ComponentProps<typeof CVPreview>) {
  return (
    <Suspense fallback={<LoadingFallback className="h-full" />}>
      <CVPreview {...props} />
    </Suspense>
  );
}
