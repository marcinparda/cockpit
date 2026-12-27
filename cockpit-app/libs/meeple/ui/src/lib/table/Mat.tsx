import type { ReactNode } from 'react';

interface MatProps {
  children: ReactNode;
}

/**
 * The play mat: the whole screen seen from above. One fixed set of colours, the same in
 * light and dark mode. Everything in Meeple lies on it.
 */
export function Mat({ children }: MatProps) {
  return (
    <div className="meeple-mat relative flex min-h-dvh flex-col gap-3 overflow-x-hidden bg-[radial-gradient(120%_80%_at_30%_15%,#1f5a5d,#113b3f_75%)] p-3 font-sans text-lg text-[#f3ead7]">
      {children}
    </div>
  );
}
