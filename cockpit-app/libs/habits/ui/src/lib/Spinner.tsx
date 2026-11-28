import { cn } from '@cockpit-app/shared-utils';

interface SpinnerProps {
  className?: string;
}

export function Spinner({ className }: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn(
        'border-primary h-8 w-8 animate-spin rounded-full border-4 border-t-transparent',
        className,
      )}
    />
  );
}
