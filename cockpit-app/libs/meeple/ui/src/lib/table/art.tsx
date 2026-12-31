/** The things lying on the mat: flat vector art, each drawn in a 0 0 100 100 box and decorative. */

const shadow = 'var(--color-felt-shadow)';

export function HourglassArt() {
  return (
    <svg viewBox="-60 -95 120 190" aria-hidden className="h-full w-full">
      <g transform="translate(6 8)" fill={shadow} opacity=".45">
        <rect x="-52" y="-86" width="104" height="172" rx="12" />
      </g>
      <path
        d="M-36-70h72c0 38-28 48-30 70 2 22 30 32 30 70h-72c0-38 28-48 30-70-2-22-30-32-30-70z"
        fill="var(--color-glass)"
        opacity=".65"
      />
      <path
        d="M-27-38h54C20-20 5-14 3 0h-6c-2-14-17-20-24-38zM-31 68C-28 40-8 46 0 24c8 22 28 16 31 44z"
        fill="var(--color-signal)"
      />
      <rect x="-1.5" y="0" width="3" height="30" fill="var(--color-signal)" />
      <rect
        x="-52"
        y="-88"
        width="104"
        height="19"
        rx="7"
        fill="var(--color-oak-light)"
      />
      <rect
        x="-52"
        y="69"
        width="104"
        height="19"
        rx="7"
        fill="var(--color-oak-light)"
      />
      <path
        d="M-46-70v140M46-70v140"
        stroke="var(--color-oak)"
        strokeWidth="7"
      />
    </svg>
  );
}

export function DiceArt() {
  return (
    <svg viewBox="-60 -60 120 120" aria-hidden className="h-full w-full">
      <rect
        x="-40"
        y="-34"
        width="64"
        height="64"
        rx="8"
        fill={shadow}
        opacity=".45"
        transform="translate(6 8)"
      />
      <rect
        x="-42"
        y="-38"
        width="64"
        height="64"
        rx="8"
        fill="var(--color-gold)"
      />
      <circle cx="-30" cy="-26" r="5" fill="var(--color-ink)" />
      <circle cx="-10" cy="-6" r="5" fill="var(--color-ink)" />
      <circle cx="10" cy="14" r="5" fill="var(--color-ink)" />
      <rect
        x="2"
        y="2"
        width="52"
        height="52"
        rx="22"
        fill="var(--color-ember)"
        transform="translate(0 -4)"
      />
      <circle cx="18" cy="14" r="5" fill="white" />
      <circle cx="38" cy="14" r="5" fill="white" />
      <circle cx="18" cy="34" r="5" fill="white" />
      <circle cx="38" cy="34" r="5" fill="white" />
    </svg>
  );
}

export function SpyArt() {
  return (
    <svg viewBox="-60 -60 120 120" aria-hidden className="h-full w-full">
      <ellipse cx="6" cy="10" rx="48" ry="42" fill={shadow} opacity=".45" />
      <rect
        x="-48"
        y="-44"
        width="82"
        height="100"
        rx="6"
        fill="var(--color-paper)"
      />
      <rect
        x="-38"
        y="-34"
        width="62"
        height="8"
        rx="3"
        fill="var(--color-pencil)"
      />
      <rect
        x="-38"
        y="-18"
        width="48"
        height="8"
        rx="3"
        fill="var(--color-pencil)"
      />
      <circle cx="14" cy="14" r="26" fill="var(--color-glass)" opacity=".65" />
      <circle
        cx="14"
        cy="14"
        r="26"
        fill="none"
        stroke="var(--color-oak)"
        strokeWidth="8"
      />
      <path
        d="M33 33l24 24"
        stroke="var(--color-oak)"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <text
        x="14"
        y="25"
        textAnchor="middle"
        fontSize="32"
        fontWeight="700"
        fill="var(--color-wine)"
      >
        ?
      </text>
    </svg>
  );
}

export function MeepleArt() {
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden className="h-full w-full">
      <path
        transform="translate(4 6)"
        d="M0-42c10 0 17 7 17 15 0 4-1 7-3 10 13 3 27 9 27 18 0 5-6 7-20 7 3 10 11 18 13 25 0 4-1 5-5 5H11c-4 0-5-8-11-8s-7 8-11 8h-18c-4 0-5-1-5-5 2-7 10-15 13-25-14 0-20-2-20-7 0-9 14-15 27-18-2-3-3-6-3-10 0-8 7-15 17-15z"
        fill={shadow}
        opacity=".45"
      />
      <path
        d="M0-42c10 0 17 7 17 15 0 4-1 7-3 10 13 3 27 9 27 18 0 5-6 7-20 7 3 10 11 18 13 25 0 4-1 5-5 5H11c-4 0-5-8-11-8s-7 8-11 8h-18c-4 0-5-1-5-5 2-7 10-15 13-25-14 0-20-2-20-7 0-9 14-15 27-18-2-3-3-6-3-10 0-8 7-15 17-15z"
        fill="var(--color-signal)"
      />
    </svg>
  );
}

/** Faint hexagons printed on the mat, like a Catan board. */
export function MatPattern() {
  const centres = [
    [60, 330],
    [130, 290],
    [130, 370],
    [200, 330],
    [270, 290],
    [270, 370],
    [340, 330],
  ];
  return (
    <svg
      viewBox="0 0 390 640"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <g
        opacity=".5"
        fill="none"
        stroke="var(--color-felt-line)"
        strokeWidth="2"
      >
        {centres.map(([x, y]) => (
          <path
            key={`${x}-${y}`}
            d={`M${x - 46} ${y}l23-40h46l23 40-23 40h-46z`}
          />
        ))}
      </g>
    </svg>
  );
}

/** The Narrator: an open book with a speech bubble. */
export function NarratorArt() {
  return (
    <svg viewBox="-60 -60 120 120" aria-hidden className="h-full w-full">
      <ellipse cx="4" cy="18" rx="54" ry="34" fill={shadow} opacity=".45" />
      <path d="M-52 -4h50v52h-50z" fill="var(--color-paper)" />
      <path d="M2 -4h50v52H2z" fill="var(--color-paper-shade)" />
      <path d="M-2 -4h4v52h-4z" fill="var(--color-oak)" />
      <rect
        x="-44"
        y="6"
        width="34"
        height="5"
        rx="2"
        fill="var(--color-pencil)"
      />
      <rect
        x="-44"
        y="18"
        width="30"
        height="5"
        rx="2"
        fill="var(--color-pencil)"
      />
      <rect
        x="10"
        y="6"
        width="34"
        height="5"
        rx="2"
        fill="var(--color-pencil)"
      />
      <path
        d="M-8 -50h50a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H18l-12 12v-12h-14a8 8 0 0 1-8-8v-20a8 8 0 0 1 8-8z"
        fill="var(--color-brass)"
      />
      <circle cx="4" cy="-32" r="3.5" fill="var(--color-walnut)" />
      <circle cx="18" cy="-32" r="3.5" fill="var(--color-walnut)" />
      <circle cx="32" cy="-32" r="3.5" fill="var(--color-walnut)" />
    </svg>
  );
}
