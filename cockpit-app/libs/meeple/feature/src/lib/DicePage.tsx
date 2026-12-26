import { useEffect, useRef, useState } from 'react';
import {
  canUse3D,
  DiceRollView,
  DiceSetupView,
  type DiceRoll,
  type DieStyle,
} from '@cockpit-app/meeple-ui';
import { hasEventDie, roll, startDice, type DiceGame } from './dice/rolls';
import { readDice, writeDice, type StoredDice } from './dice/storage';

/** How long the dice tumble before the result shows. A tap in that time does nothing. */
export const ROLL_MS = 700;

/** The 3D throw ends itself; if it never reports, the dice show after this anyway. */
export const ROLL_3D_FALLBACK_MS = 3000;

export function DicePage() {
  const [use3d] = useState(canUse3D);
  const [incoming, setIncoming] = useState<DiceRoll | null>(null);
  const [throwId, setThrowId] = useState(0);
  const [stored, setStored] = useState<StoredDice>(readDice);
  // What is shown: the stored game's last roll appears only once the dice stopped.
  const [shown, setShown] = useState<DiceGame | null>(stored.game);
  const [rolling, setRolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const busy = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  function save(next: StoredDice) {
    setStored(next);
    writeDice(next);
  }

  function onRoll(game: DiceGame) {
    if (busy.current) return;
    busy.current = true;
    const next = roll(game, Math.random);
    // Stored at the tap: closing the App mid-roll keeps the roll, and it can't be redone.
    save({ ...stored, game: next });
    setRolling(true);
    if (use3d) {
      setIncoming(next.history[0] ?? null);
      setThrowId((n) => n + 1);
    }
    timer.current = setTimeout(
      () => settle(next),
      use3d ? ROLL_3D_FALLBACK_MS : ROLL_MS,
    );
  }

  function settle(next: DiceGame) {
    clearTimeout(timer.current);
    setShown(next);
    setIncoming(null);
    setRolling(false);
    busy.current = false;
  }

  if (!stored.game || !shown) {
    return (
      <DiceSetupView
        initial={stored.setup}
        onStart={(setup) => {
          const game = startDice(setup);
          save({ ...stored, setup, game });
          setShown(game);
        }}
      />
    );
  }

  return (
    <DiceRollView
      current={shown.history[0] ?? null}
      history={shown.history}
      counts={shown.counts}
      withEvent={hasEventDie(shown.setup)}
      fair={shown.setup.fair}
      rolling={rolling}
      incoming={incoming}
      throwId={throwId}
      use3d={use3d}
      style={stored.style}
      // A new style only redraws the last roll: the game is not touched.
      onStyleChange={(style: DieStyle) => save({ ...stored, style })}
      onSettled={() => {
        if (busy.current && stored.game) settle(stored.game);
      }}
      onRoll={() => onRoll(stored.game as DiceGame)}
      onNewGame={() => {
        clearTimeout(timer.current);
        busy.current = false;
        setRolling(false);
        setIncoming(null);
        setShown(null);
        save({
          ...stored,
          setup: stored.game?.setup ?? stored.setup,
          game: null,
        });
      }}
    />
  );
}
