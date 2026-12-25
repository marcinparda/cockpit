import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  /** Rendered under the description, e.g. a link to the page that fills the screen. */
  action?: ReactNode;
}

/** The screen of a page that has nothing to show yet. */
export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <section className="flex flex-col items-center gap-2 py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-muted-foreground max-w-sm text-sm">{description}</p>
      {action}
    </section>
  );
}
