import type { ReactNode } from 'react';
import { useToday } from './useToday';

interface WithTodayProps {
  children: (today: string) => ReactNode;
}

/** Holds a page back until Settings give it a timezone, so it never shows or sends the wrong day. */
export function WithToday({ children }: WithTodayProps) {
  const today = useToday();
  if (!today) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }
  return <>{children(today)}</>;
}
