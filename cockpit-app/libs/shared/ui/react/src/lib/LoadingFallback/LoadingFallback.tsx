import { cn } from '@cockpit-app/shared-utils';

interface LoadingFallbackProps {
  className?: string;
}

/** `Suspense` fallback shown while a lazily loaded route or component downloads. */
export function LoadingFallback({ className }: LoadingFallbackProps) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn('flex items-center justify-center p-8', className)}
    >
      <div className="border-primary h-8 w-8 animate-spin rounded-full border-4 border-t-transparent" />
    </div>
  );
}
