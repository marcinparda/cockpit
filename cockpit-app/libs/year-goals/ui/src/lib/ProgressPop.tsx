import { useState, type ReactNode } from 'react';
import { usePrefersReducedMotion } from '@cockpit-app/shared-react-ui';
import { tidyNumber } from './tidyNumber';

interface ProgressPopProps {
  /** The progress this wraps; the animation plays each time it goes up. */
  value: number;
  children: ReactNode;
  className?: string;
}

const BURST = [0, 60, 120, 180, 240, 300];

/**
 * Wraps a shown number: when `value` goes up the number jumps, a "+1" flies off
 * and a small burst comes out. Nothing moves with reduced motion, and nothing
 * ever catches a tap.
 */
export function ProgressPop({ value, children, className }: ProgressPopProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [seen, setSeen] = useState(value);
  const [pop, setPop] = useState<{ key: number; delta: number } | null>(null);

  if (value !== seen) {
    setSeen(value);
    setPop(
      value > seen ? { key: (pop?.key ?? 0) + 1, delta: value - seen } : null,
    );
  }

  const playing = pop !== null && !reducedMotion;
  return (
    <span className={`relative inline-block ${className ?? ''}`}>
      {playing && (
        <style>{`
          @keyframes progress-jump { 0% { transform: scale(1); } 40% { transform: scale(1.35); } 100% { transform: scale(1); } }
          @keyframes progress-fly { 0% { transform: translateY(0); opacity: 1; } 100% { transform: translateY(-2rem); opacity: 0; } }
          @keyframes progress-burst { 0% { transform: rotate(var(--a)) translateY(0); opacity: 1; } 100% { transform: rotate(var(--a)) translateY(-1.75rem); opacity: 0; } }
        `}</style>
      )}
      <span
        key={playing ? pop.key : 'still'}
        className="inline-block"
        style={
          playing ? { animation: 'progress-jump 0.45s ease-out' } : undefined
        }
      >
        {children}
      </span>
      {playing && (
        <span
          key={`fx-${pop.key}`}
          aria-hidden="true"
          data-testid="progress-pop"
          className="pointer-events-none absolute inset-0"
        >
          <span
            className="absolute -top-1 left-full text-sm font-bold text-green-600 dark:text-green-400"
            style={{ animation: 'progress-fly 0.9s ease-out forwards' }}
            onAnimationEnd={() => setPop(null)}
          >
            +{tidyNumber(pop.delta)}
          </span>
          {BURST.map((angle) => (
            <span
              key={angle}
              className="absolute top-1/2 left-1/2 size-1.5 rounded-full bg-amber-400"
              style={
                {
                  '--a': `${angle}deg`,
                  animation: 'progress-burst 0.6s ease-out forwards',
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      )}
    </span>
  );
}
