import { Ban, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { Button } from '@cockpit-app/shared-react-ui';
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

/**
 * One card per player on a single screen, whatever the number of players. A tap anywhere
 * but on the controls ends the turn. The active card stands out by a thick border, a
 * label and a larger clock, not by colour alone.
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
  const rows = Math.ceil(cards.length / 2);
  const overLimit = limitMs !== null && turnMs >= limitMs;

  return (
    <div className="relative flex h-[calc(100dvh-9rem)] min-h-80 flex-col gap-3">
      {/* Fills the screen behind the cards: a tap anywhere but on the controls lands here. */}
      <button
        type="button"
        aria-label="End turn"
        disabled={paused}
        className="absolute inset-0 rounded-xl outline-none focus-visible:ring-2"
        onClick={onTap}
      />
      <ul
        className="pointer-events-none relative grid min-h-0 flex-1 grid-cols-2 gap-2"
        style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
      >
        {cards.map((card, i) => {
          const isActive = i === active;
          return (
            <li
              key={i}
              aria-current={isActive ? 'true' : undefined}
              className={cn(
                'bg-card flex min-h-0 flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 text-center',
                isActive
                  ? 'border-foreground border-8 shadow-lg'
                  : 'opacity-70',
                isActive && overLimit && 'bg-destructive/20',
              )}
              style={{ borderBottomColor: isActive ? undefined : card.color }}
            >
              <span className="flex items-center gap-1 font-medium">
                <span
                  aria-hidden
                  className="size-3 rounded-full"
                  style={{ backgroundColor: card.color }}
                />
                {card.name}
              </span>
              <span
                className={cn(
                  'font-mono tabular-nums',
                  isActive ? 'text-4xl font-bold' : 'text-2xl',
                )}
              >
                {formatTime(card.totalMs)}
              </span>
              {isActive && (
                <span className="text-sm font-semibold uppercase">
                  {paused ? 'Paused' : 'Your turn'}
                  {limitMs !== null &&
                    ` · ${formatTime(turnMs)} / ${formatTime(limitMs)}`}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <div className="relative grid shrink-0 grid-cols-4 gap-2">
        <Button variant="outline" onClick={paused ? onResume : onPause}>
          {paused ? <Play /> : <Pause />}
          {paused ? 'Resume' : 'Pause'}
        </Button>
        <Button variant="outline" disabled={!canUndo} onClick={onUndo}>
          <RotateCcw /> Undo
        </Button>
        <Button variant="outline" onClick={onSkip}>
          <Ban /> Skip
        </Button>
        <Button variant="destructive" onClick={onEnd}>
          <Square /> End game
        </Button>
      </div>
    </div>
  );
}
