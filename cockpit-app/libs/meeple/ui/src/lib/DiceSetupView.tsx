import { useState } from 'react';
import { Switch } from '@cockpit-app/shared-react-ui';
import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
import type { DiceGameKind, DiceSetup } from './diceShared';

interface DiceSetupViewProps {
  /** The last choice, which the form starts from. */
  initial: DiceSetup;
  onStart: (setup: DiceSetup) => void;
}

const GAMES: { kind: DiceGameKind; label: string }[] = [
  { kind: 'catan', label: 'Catan' },
  { kind: 'two-dice', label: 'Another two-dice game' },
];

/** Before the game: what is played, which expansions change the dice, fair or ordinary dice. */
export function DiceSetupView({ initial, onStart }: DiceSetupViewProps) {
  const [setup, setSetup] = useState(initial);

  return (
    <>
      <TableTab />
      <PaperSheet title="Dice">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-bold">Game</legend>
          {GAMES.map(({ kind, label }) => (
            <label key={kind} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="game"
                className="size-5"
                checked={setup.game === kind}
                onChange={() => setSetup({ ...setup, game: kind })}
              />
              {label}
            </label>
          ))}
        </fieldset>

        {setup.game === 'catan' && (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-bold">Expansions</legend>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={setup.citiesKnights}
                onChange={(e) =>
                  setSetup({ ...setup, citiesKnights: e.target.checked })
                }
              />
              Cities &amp; Knights (adds the event die)
            </label>
            <p className="text-sm">
              Seafarers and Traders &amp; Barbarians roll the same two dice.
            </p>
          </fieldset>
        )}

        <div className="flex min-h-11 items-center justify-between gap-3">
          <span id="fair-label">Fair dice</span>
          <Switch
            checked={setup.fair}
            aria-labelledby="fair-label"
            onCheckedChange={(fair) => setSetup({ ...setup, fair })}
          />
        </div>
        <p className="-mt-2 text-sm">
          {setup.fair
            ? 'Rolls stay close to the odds.'
            : 'Ordinary random dice: pure luck.'}
        </p>

        <WoodButton className="min-h-14 text-xl" onClick={() => onStart(setup)}>
          Start
        </WoodButton>
      </PaperSheet>
    </>
  );
}
