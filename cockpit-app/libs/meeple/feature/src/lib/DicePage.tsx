import { useEffect, useRef, useState } from 'react';
import { DiceRollView, DiceSetupView } from '@cockpit-app/meeple-ui';
import { hasEventDie, roll, startDice, type DiceGame } from './dice/rolls';
import { readDice, writeDice, type StoredDice } from './dice/storage';

/** How long the dice tumble before the result shows. A tap in that time does nothing. */
export const ROLL_MS = 700;

export function DicePage() {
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
    timer.current = setTimeout(() => {
      setShown(next);
      setRolling(false);
      busy.current = false;
    }, ROLL_MS);
  }

  if (!stored.game || !shown) {
    return (
      <DiceSetupView
        initial={stored.setup}
        onStart={(setup) => {
          const game = startDice(setup);
          save({ setup, game });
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
      onRoll={() => onRoll(stored.game as DiceGame)}
      onNewGame={() => {
        clearTimeout(timer.current);
        busy.current = false;
        setRolling(false);
        setShown(null);
        save({ setup: stored.game?.setup ?? stored.setup, game: null });
      }}
    />
  );
}
