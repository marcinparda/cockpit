import { useState } from 'react';
import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
import { formatLeft, playerName } from './spyShared';

/** The step between players: nothing secret on screen, so the phone can be passed. */
interface SpyPassViewProps {
  player: number;
  onReady: () => void;
}

export function SpyPassView({ player, onReady }: SpyPassViewProps) {
  return (
    <>
      <TableTab />
      <PaperSheet title="Pass the phone">
        <p className="text-xl">
          Give the phone to <strong>{playerName(player)}</strong>. Nobody else
          should look.
        </p>
        <WoodButton className="min-h-14 text-xl" onClick={onReady}>
          I am player {player + 1}
        </WoodButton>
      </PaperSheet>
    </>
  );
}

interface SpyRoleViewProps {
  player: number;
  /** The secret word, or null for a spy. */
  word: string | null;
  /** What a spy is told about the word (its category), when the hint is on. */
  hint: string | null;
  isLast: boolean;
  onDone: () => void;
}

/** The role shows only while the card is held: it hides on release, leaving or losing focus. */
export function SpyRoleView({
  player,
  word,
  hint,
  isLast,
  onDone,
}: SpyRoleViewProps) {
  const [held, setHeld] = useState(false);
  const hide = () => setHeld(false);

  return (
    <PaperSheet title={playerName(player)}>
      <button
        type="button"
        aria-label="Hold to see your role"
        aria-pressed={held}
        className="flex min-h-48 touch-none items-center justify-center rounded-[10px] bg-[#6d2130] p-4 text-center text-3xl font-bold text-[#f6efdf] shadow-[0_5px_0_#3d1119] outline-none select-none focus-visible:ring-4 focus-visible:ring-[#2b231a]"
        onPointerDown={() => setHeld(true)}
        onPointerUp={hide}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onContextMenu={(e) => e.preventDefault()}
        onBlur={hide}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') setHeld(true);
        }}
        onKeyUp={hide}
      >
        {held ? (
          <span data-testid="role" className="flex flex-col gap-2">
            {word === null ? (
              <>
                <span>You are a spy</span>
                {hint && (
                  <span className="text-xl font-normal">Category: {hint}</span>
                )}
              </>
            ) : (
              word
            )}
          </span>
        ) : (
          'Hold to see your role'
        )}
      </button>
      <WoodButton className="min-h-14 text-xl" onClick={onDone}>
        {isLast ? 'Hide and start the discussion' : 'Hide and pass on'}
      </WoodButton>
    </PaperSheet>
  );
}

interface SpyDiscussionViewProps {
  starter: number;
  /** Time left on the discussion timer; null when there is none. */
  leftMs: number | null;
  onReveal: () => void;
}

export function SpyDiscussionView({
  starter,
  leftMs,
  onReveal,
}: SpyDiscussionViewProps) {
  return (
    <>
      <TableTab />
      <PaperSheet title="Discussion">
        <p className="text-xl">
          <strong>{playerName(starter)}</strong> starts.
        </p>
        {leftMs !== null && (
          <p
            role="timer"
            aria-label="Time left"
            className="font-serif text-5xl font-bold"
          >
            {leftMs > 0 ? formatLeft(leftMs) : "Time's up!"}
          </p>
        )}
        <WoodButton className="min-h-14 text-xl" onClick={onReveal}>
          Reveal
        </WoodButton>
      </PaperSheet>
    </>
  );
}

interface SpyRevealViewProps {
  word: string;
  category: string;
  spies: number[];
  onNewRound: () => void;
  onChangeSettings: () => void;
}

export function SpyRevealView({
  word,
  category,
  spies,
  onNewRound,
  onChangeSettings,
}: SpyRevealViewProps) {
  return (
    <>
      <TableTab />
      <PaperSheet title="Reveal">
        <p>
          The word was{' '}
          <strong data-testid="revealed-word" className="text-2xl">
            {word}
          </strong>{' '}
          ({category}).
        </p>
        <p>
          {spies.length === 1 ? 'The spy was' : 'The spies were'}{' '}
          <strong data-testid="revealed-spies">
            {spies.map(playerName).join(', ')}
          </strong>
          .
        </p>
        <WoodButton className="min-h-14 text-xl" onClick={onNewRound}>
          New round
        </WoodButton>
        <WoodButton onClick={onChangeSettings}>Change settings</WoodButton>
      </PaperSheet>
    </>
  );
}
