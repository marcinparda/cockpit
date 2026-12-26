import type { ReactNode } from 'react';

interface ProgressRingProps {
  /** Share of the goal done, 0 to 1 (more is drawn as full). */
  fraction: number;
  /** The ring's colour: any CSS colour. */
  color: string;
  /** What a screen reader says for the ring, e.g. "14 of 30". */
  label: string;
  children?: ReactNode;
}

const SIZE = 120;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** A large progress ring with its content (the number) inside. */
export function ProgressRing({
  fraction,
  color,
  label,
  children,
}: ProgressRingProps) {
  const shown = Math.min(1, Math.max(0, fraction));
  return (
    <div
      role="img"
      aria-label={label}
      className="relative mx-auto aspect-square w-full max-w-[9rem]"
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full -rotate-90">
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-muted-foreground/20"
        />
        <circle
          data-testid="ring-progress"
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          stroke={color}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - shown)}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center"
      >
        {children}
      </div>
    </div>
  );
}
