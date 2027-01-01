import { EVENT_LABELS, type EventFace } from './diceShared';
import { DIE, INK, PAPER, WHITE } from './palette';

const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [
    [1, 1],
    [3, 3],
  ],
  3: [
    [1, 1],
    [2, 2],
    [3, 3],
  ],
  4: [
    [1, 1],
    [3, 1],
    [1, 3],
    [3, 3],
  ],
  5: [
    [1, 1],
    [3, 1],
    [2, 2],
    [1, 3],
    [3, 3],
  ],
  6: [
    [1, 1],
    [3, 1],
    [1, 2],
    [3, 2],
    [1, 3],
    [3, 3],
  ],
};

interface DieFaceProps {
  value: number;
  /** Yellow dice are square-cornered, red ones round, so they differ without colour. */
  color: 'yellow' | 'red';
  className?: string;
}

/** A numbered die drawn with pips. Yellow has square corners, red is round, and both are labelled. */
export function DieFace({ value, color, className = '' }: DieFaceProps) {
  const yellow = color === 'yellow';
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${yellow ? 'Yellow' : 'Red'} die ${value}`}
      className={className}
    >
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx={yellow ? 6 : 30}
        fill={yellow ? DIE.yellow : DIE.red}
        stroke={INK}
        strokeWidth="5"
      />
      {PIPS[value]?.map(([x, y]) => (
        <circle
          key={`${x}${y}`}
          cx={x * 25}
          cy={y * 25}
          r="8"
          fill={yellow ? INK : WHITE}
        />
      ))}
    </svg>
  );
}

interface EventDieFaceProps {
  face: EventFace;
  className?: string;
}

/** The event die: a ship, or a gate (an arch) in yellow, blue or green, with its name written on it. */
export function EventDieFace({ face, className = '' }: EventDieFaceProps) {
  const fills: Record<EventFace, string> = {
    ship: DIE.ship,
    yellow: DIE.yellow,
    blue: DIE.blue,
    green: DIE.green,
  };
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Event die: ${EVENT_LABELS[face]}`}
      className={className}
    >
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="14"
        fill={PAPER}
        stroke={INK}
        strokeWidth="5"
      />
      {face === 'ship' ? (
        <g fill={fills.ship}>
          <path d="M20 62h60l-10 14H30z" />
          <rect x="48" y="22" width="4" height="40" />
          <path d="M54 24l22 30H54z" />
          <path d="M46 30L28 54h18z" />
        </g>
      ) : (
        <path
          d="M26 80V50a24 24 0 0 1 48 0v30H62V50a12 12 0 0 0-24 0v30z"
          fill={fills[face]}
          stroke={INK}
          strokeWidth="3"
        />
      )}
      <text
        x="50"
        y="93"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill={INK}
        aria-hidden
      >
        {face === 'ship' ? 'SHIP' : `GATE ${face.toUpperCase()}`}
      </text>
    </svg>
  );
}
