import { lazy, Suspense, type ComponentProps } from 'react';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';

const MonacoEditor = lazy(() =>
  import('./MonacoEditor').then((m) => ({ default: m.MonacoEditor })),
);

/** `MonacoEditor` loaded on demand: monaco stays out of the main chunk. */
export function LazyMonacoEditor(props: ComponentProps<typeof MonacoEditor>) {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <MonacoEditor {...props} />
    </Suspense>
  );
}
