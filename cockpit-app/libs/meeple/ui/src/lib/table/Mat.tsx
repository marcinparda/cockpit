import type { ReactNode } from 'react';

interface MatProps {
  children: ReactNode;
}

/**
 * The play mat: the whole screen seen from above. One fixed set of colours, the same in
 * light and dark mode. Everything in Meeple lies on it. The mat fills the screen; what lies on
 * it stays within 1920px, as wide as the other Apps' header and content (`AppShell`).
 */
export function Mat({ children }: MatProps) {
  return (
    <div className="meeple-mat text-cream relative flex min-h-dvh flex-col overflow-x-hidden bg-[radial-gradient(120%_80%_at_30%_15%,var(--color-felt-light),var(--color-felt)_75%)] p-3 font-sans text-lg">
      <div className="mx-auto flex w-full max-w-[1920px] flex-1 flex-col gap-3">
        {children}
      </div>
    </div>
  );
}
