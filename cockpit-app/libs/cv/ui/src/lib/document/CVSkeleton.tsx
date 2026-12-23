import { Skeleton } from '@cockpit-app/shared-react-ui';

/** CV-shaped placeholder shown while the user loads. */
export function CVSkeleton() {
  return (
    <div
      aria-busy="true"
      className="cv-light bg-background print:bg-background mx-auto max-w-4xl p-8 print:m-0 print:max-w-none print:p-2"
    >
      <Skeleton className="h-14 w-sm" />
      <Skeleton className="mt-2 h-6 w-md" />
      <Skeleton className="mt-4 h-6 w-full" />
      <Skeleton className="mt-4 h-44 w-full" />
      <Skeleton className="mt-4 h-24 w-full" />
      <Skeleton className="mt-4 h-96 w-full" />
      <Skeleton className="mt-4 h-96 w-full" />
      <Skeleton className="mt-4 h-96 w-full" />
    </div>
  );
}
