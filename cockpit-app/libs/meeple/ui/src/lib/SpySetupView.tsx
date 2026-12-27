import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button, Input, Switch } from '@cockpit-app/shared-react-ui';
import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
import { MIN_SPY_PLAYERS, maxSpies, type SpySetup } from './spyShared';

interface SpySetupViewProps {
  /** The last choice, which the form starts from. */
  initial: SpySetup;
  /** Every word category that can be chosen. */
  categories: string[];
  onStart: (setup: SpySetup) => void;
}

const toCount = (text: string) =>
  /^\d+$/.test(text.trim()) ? Number(text) : NaN;

/** Before the round: how many play, how many are spies, which words, hint and timer. */
export function SpySetupView({
  initial,
  categories,
  onStart,
}: SpySetupViewProps) {
  const [players, setPlayers] = useState(String(initial.players));
  const [spies, setSpies] = useState(String(initial.spies));
  const [chosen, setChosen] = useState(initial.categories);
  const [hint, setHint] = useState(initial.hint);
  const [minutes, setMinutes] = useState(
    initial.timerMinutes ? String(initial.timerMinutes) : '',
  );

  const playerCount = toCount(players);
  const spyCount = toCount(spies);
  const playersOk = playerCount >= MIN_SPY_PLAYERS;
  const spiesOk =
    playersOk && spyCount >= 1 && spyCount <= maxSpies(playerCount);
  const minutesNumber = minutes.trim() === '' ? null : Number(minutes);
  const minutesOk =
    minutesNumber === null ||
    (Number.isFinite(minutesNumber) && minutesNumber > 0);

  let problem: string | null = null;
  if (!playersOk) problem = `At least ${MIN_SPY_PLAYERS} players.`;
  else if (!spiesOk)
    problem = `At most ${maxSpies(playerCount)} ${
      maxSpies(playerCount) === 1 ? 'spy' : 'spies'
    } with ${playerCount} players.`;
  else if (chosen.length === 0) problem = 'Choose at least one category.';
  else if (!minutesOk) problem = 'The timer needs a number of minutes.';

  function setCount(
    setter: (text: string) => void,
    current: number,
    by: 1 | -1,
    min: number,
  ) {
    setter(String(Math.max(min, (Number.isNaN(current) ? min : current) + by)));
  }

  function toggle(category: string) {
    setChosen((current) =>
      current.includes(category)
        ? current.filter((c) => c !== category)
        : [...current, category],
    );
  }

  return (
    <>
      <TableTab />
      <PaperSheet title="Spy">
        <Counter
          label="Number of players"
          value={players}
          onChange={setPlayers}
          onStep={(by) =>
            setCount(setPlayers, playerCount, by, MIN_SPY_PLAYERS)
          }
          minusDisabled={playersOk && playerCount <= MIN_SPY_PLAYERS}
          plusDisabled={false}
          noun="players"
        />
        <Counter
          label="Number of spies"
          value={spies}
          onChange={setSpies}
          onStep={(by) => setCount(setSpies, spyCount, by, 1)}
          minusDisabled={spyCount <= 1}
          plusDisabled={playersOk && spyCount >= maxSpies(playerCount)}
          noun="spies"
        />

        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-bold">Word categories</legend>
          {categories.map((category) => (
            <label key={category} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={chosen.includes(category)}
                onChange={() => toggle(category)}
              />
              {category}
            </label>
          ))}
        </fieldset>

        <div className="flex min-h-11 items-center justify-between gap-3">
          <span id="hint-label">Show spies the category</span>
          <Switch
            checked={hint}
            aria-labelledby="hint-label"
            onCheckedChange={setHint}
          />
        </div>

        <label className="flex items-center justify-between gap-3">
          <span>Discussion timer, in minutes (empty: no timer)</span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            className="w-24"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>

        {problem && (
          <p role="alert" className="font-bold text-[#6d2130]">
            {problem}
          </p>
        )}

        <WoodButton
          className="min-h-14 text-xl"
          disabled={problem !== null}
          onClick={() =>
            onStart({
              players: playerCount,
              spies: spyCount,
              categories: chosen,
              hint,
              timerMinutes: minutesNumber,
            })
          }
        >
          Start
        </WoodButton>
      </PaperSheet>
    </>
  );
}

interface CounterProps {
  label: string;
  value: string;
  noun: string;
  onChange: (text: string) => void;
  onStep: (by: 1 | -1) => void;
  minusDisabled: boolean;
  plusDisabled: boolean;
}

/** A number set by buttons or by typing. */
function Counter({
  label,
  value,
  noun,
  onChange,
  onStep,
  minusDisabled,
  plusDisabled,
}: CounterProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={label}>{label}</label>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={`Fewer ${noun}`}
          disabled={minusDisabled}
          onClick={() => onStep(-1)}
        >
          <Minus />
        </Button>
        <Input
          id={label}
          type="number"
          inputMode="numeric"
          className="w-16 text-center"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button
          variant="outline"
          size="icon"
          aria-label={`More ${noun}`}
          disabled={plusDisabled}
          onClick={() => onStep(1)}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
}
