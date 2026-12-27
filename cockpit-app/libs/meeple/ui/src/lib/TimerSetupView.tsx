import { useState } from 'react';
import { ArrowDown, ArrowUp, Minus, Plus } from 'lucide-react';
import { Button, Input } from '@cockpit-app/shared-react-ui';
import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
import {
  COLORS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  defaultName,
  defaultPlayers,
  type TimerPlayer,
  type TimerSetup,
} from './timerShared';

interface TimerSetupViewProps {
  onStart: (setup: TimerSetup) => void;
}

/** Who plays: the number of players, their names, colours, order, the first one and an optional limit. */
export function TimerSetupView({ onStart }: TimerSetupViewProps) {
  const [players, setPlayers] = useState<TimerPlayer[]>(() =>
    defaultPlayers(4),
  );
  const [starting, setStarting] = useState(0);
  const [limit, setLimit] = useState('');

  function setCount(count: number) {
    const next = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, count));
    setPlayers((current) =>
      next <= current.length
        ? current.slice(0, next)
        : [...current, ...defaultPlayers(next).slice(current.length)],
    );
    setStarting((s) => Math.min(s, next - 1));
  }

  function edit(index: number, change: Partial<TimerPlayer>) {
    setPlayers((current) =>
      current.map((p, i) => (i === index ? { ...p, ...change } : p)),
    );
  }

  function move(index: number, by: -1 | 1) {
    const target = index + by;
    if (target < 0 || target >= players.length) return;
    setPlayers((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setStarting((s) => (s === index ? target : s === target ? index : s));
  }

  function nextColor(color: string) {
    return COLORS[(COLORS.indexOf(color) + 1) % COLORS.length];
  }

  function start() {
    const seconds = Number(limit);
    onStart({
      players: players.map((p, i) => ({
        ...p,
        name: p.name.trim() || defaultName(i),
      })),
      starting,
      limitMs: seconds > 0 ? Math.round(seconds * 1000) : null,
    });
  }

  return (
    <>
      <TableTab />
      <PaperSheet title="Turn timer">
        <div className="flex items-center justify-between gap-3">
          <span id="count-label">Number of players</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Fewer players"
              disabled={players.length <= MIN_PLAYERS}
              onClick={() => setCount(players.length - 1)}
            >
              <Minus />
            </Button>
            <output aria-labelledby="count-label" className="w-6 text-center">
              {players.length}
            </output>
            <Button
              variant="outline"
              size="icon"
              aria-label="More players"
              disabled={players.length >= MAX_PLAYERS}
              onClick={() => setCount(players.length + 1)}
            >
              <Plus />
            </Button>
          </div>
        </div>

        <ul className="flex flex-col gap-2">
          {players.map((player, i) => (
            <li key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name="starting"
                className="size-5"
                aria-label={`Player ${i + 1} starts`}
                checked={starting === i}
                onChange={() => setStarting(i)}
              />
              <button
                type="button"
                className="size-11 shrink-0 rounded-full border"
                style={{ backgroundColor: player.color }}
                aria-label={`Change colour of player ${i + 1}`}
                onClick={() => edit(i, { color: nextColor(player.color) })}
              />
              <Input
                aria-label={`Name of player ${i + 1}`}
                value={player.name}
                onChange={(e) => edit(i, { name: e.target.value })}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Move player ${i + 1} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Move player ${i + 1} down`}
                disabled={i === players.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </Button>
            </li>
          ))}
        </ul>

        <label className="flex items-center justify-between gap-3">
          <span>Limit per turn, in seconds (empty: no limit)</span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            className="w-24"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>

        <WoodButton className="min-h-14 text-xl" onClick={start}>
          Start
        </WoodButton>
      </PaperSheet>
    </>
  );
}
