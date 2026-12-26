import type { CSSProperties } from 'react';
import { Pause, Play, RotateCcw, SkipForward, Square } from 'lucide-react';
import { cn } from '@cockpit-app/shared-utils';
import { formatTime, type TimerPlayer } from './timerShared';

interface TimerPlayCard extends TimerPlayer {
  totalMs: number;
}

interface TimerPlayViewProps {
  cards: TimerPlayCard[];
  active: number;
  paused: boolean;
  /** The active turn's time, when a limit is set. */
  limitMs: number | null;
  turnMs: number;
  canUndo: boolean;
  onTap: () => void;
  onPause: () => void;
  onResume: () => void;
  onUndo: () => void;
  onSkip: () => void;
  onEnd: () => void;
}

/** Players per side of the table, clockwise from the bottom: bottom, left, top, right. */
const SEATS: Record<number, [number, number, number, number]> = {
  2: [1, 0, 1, 0],
  3: [1, 1, 0, 1],
  4: [1, 1, 1, 1],
  5: [1, 2, 1, 1],
  6: [1, 2, 1, 2],
  7: [1, 3, 1, 2],
  8: [1, 3, 1, 3],
};

type Side = 0 | 1 | 2 | 3;

interface Seat {
  side: Side;
  /** Grid cell on the table (the middle has 6 rows, so 1, 2 or 3 seats share a side). */
  style: CSSProperties;
}

/** Where each player sits, in player order, going clockwise from the bottom. */
function seatPlayers(count: number): Seat[] {
  const perSide = SEATS[Math.min(8, Math.max(2, count))];
  const seats: Seat[] = [];
  perSide.forEach((n, side) => {
    const span = 6 / Math.max(1, n);
    for (let k = 0; k < n; k++) {
      if (side === 0)
        seats.push({ side: 0, style: { gridArea: '8 / 1 / 9 / 4' } });
      else if (side === 2)
        seats.push({ side: 2, style: { gridArea: '1 / 1 / 2 / 4' } });
      else {
        // Clockwise: up the left edge, down the right edge.
        const slot = side === 1 ? n - 1 - k : k;
        const start = 2 + slot * span;
        seats.push({
          side: side as Side,
          style: {
            gridRow: `${start} / ${start + span}`,
            gridColumn: side === 1 ? '1' : '3',
          },
        });
      }
    }
  });
  return seats.slice(0, count);
}

const SIDE_CLASS: Record<Side, string> = {
  0: 'max-w-64 justify-self-center w-full',
  1: '[writing-mode:vertical-rl] h-full max-h-56 self-center',
  2: 'max-w-64 justify-self-center w-full rotate-180',
  3: '[writing-mode:vertical-rl] h-full max-h-56 self-center rotate-180',
};

/**
 * The players sit around the edge of the screen, each clock turned to face its player. A
 * round medal in the middle shows the active turn, points at the active player and turns
 * to face them. A tap anywhere but on the controls ends the turn. The active player stands
 * out by a thick light outline, a raised seat and the medal's pointer, not by colour alone.
 */
export function TimerPlayView({
  cards,
  active,
  paused,
  limitMs,
  turnMs,
  canUndo,
  onTap,
  onPause,
  onResume,
  onUndo,
  onSkip,
  onEnd,
}: TimerPlayViewProps) {
  const seats = seatPlayers(cards.length);
  const activeSide = seats[active]?.side ?? 0;
  const turn = activeSide * 90;
  const activeColor = cards[active]?.color;
  const overLimit = limitMs !== null && turnMs >= limitMs;

  return (
    <div className="relative -m-3 min-h-0 flex-1 p-2">
      {/* Fills the screen behind the seats: a tap anywhere but on the controls lands here. */}
      <button
        type="button"
        aria-label="End turn"
        disabled={paused}
        className="absolute inset-0 outline-none focus-visible:ring-4 focus-visible:ring-[#f3ead7] focus-visible:ring-inset"
        onClick={onTap}
      />
      <ul
        className="pointer-events-none absolute inset-2 grid gap-2"
        style={{
          gridTemplateColumns: '74px 1fr 74px',
          gridTemplateRows: '88px repeat(6, minmax(0, 1fr)) 88px',
        }}
      >
        {cards.map((card, i) => {
          const isActive = i === active;
          return (
            <li
              key={i}
              aria-current={isActive ? 'true' : undefined}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl p-2 leading-tight transition-shadow motion-reduce:transition-none',
                SIDE_CLASS[seats[i].side],
                isActive
                  ? 'shadow-[0_0_0_4px_#f3ead7,0_8px_16px_#0007]'
                  : 'opacity-90',
              )}
              style={{
                ...seats[i].style,
                backgroundColor: isActive
                  ? card.color
                  : `color-mix(in srgb, ${card.color} 45%, #0c2d30)`,
              }}
            >
              <span className="truncate [max-inline-size:100%]">
                {card.name}
              </span>
              <b className="text-2xl tabular-nums">
                {formatTime(card.totalMs)}
              </b>
              {isActive && (
                <span className="text-[10px] font-semibold whitespace-nowrap uppercase">
                  {paused ? 'Paused' : 'Your turn'}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <div className="pointer-events-none absolute inset-x-[90px] top-[96px] bottom-[96px] flex flex-col items-center justify-center gap-5">
        <div
          role="timer"
          aria-label="Turn time"
          className={cn(
            'relative grid aspect-square w-[min(100%,13.5rem)] place-items-center rounded-full bg-[radial-gradient(circle_at_35%_25%,#ecc794,#bd874c)] text-center font-bold text-[#33200c]',
            overLimit
              ? 'shadow-[0_0_0_6px_#e8563a,0_0_0_14px_#e8563a66]'
              : 'shadow-[0_0_0_6px_#9a6835,0_14px_22px_#0007]',
          )}
        >
          <span
            aria-hidden
            className="absolute -inset-[22px] transition-transform duration-300 motion-reduce:transition-none"
            style={{ transform: `rotate(${turn}deg)` }}
          >
            <span
              className="absolute bottom-0 left-1/2 -ml-[17px] border-x-[17px] border-t-[17px] border-x-transparent"
              style={{ borderTopColor: activeColor }}
            />
          </span>
          <div
            className="transition-transform duration-300 motion-reduce:transition-none"
            style={{ transform: `rotate(${turn}deg)` }}
          >
            <span className="mx-auto block max-w-36 truncate">
              {paused ? 'Paused' : cards[active]?.name}
            </span>
            <b className="block font-serif text-5xl leading-none tabular-nums">
              {formatTime(turnMs)}
            </b>
            {limitMs !== null && (
              <span className="block">of {formatTime(limitMs)}</span>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex gap-0.5 [&_button]:grid [&_button]:size-11 [&_button]:place-items-center [&_button]:rounded-full [&_button]:bg-[#0c2d30] [&_button]:text-[#f3ead7] [&_button]:outline-none [&_button]:focus-visible:ring-4 [&_button]:focus-visible:ring-[#f3ead7] [&_button:disabled]:opacity-40">
          <button
            type="button"
            aria-label={paused ? 'Resume' : 'Pause'}
            onClick={paused ? onResume : onPause}
          >
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          </button>
          <button
            type="button"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <RotateCcw aria-hidden />
          </button>
          <button type="button" aria-label="Skip" onClick={onSkip}>
            <SkipForward aria-hidden />
          </button>
          <button type="button" aria-label="End game" onClick={onEnd}>
            <Square aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
