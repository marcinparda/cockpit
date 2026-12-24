import { useCallback, useEffect, useRef, useState } from 'react';
import type { TimerSetup } from '@cockpit-app/meeple-ui';
import * as game from './game';

const KEY = 'meeple.timer';
const TICK_MS = 250;

const isNumbers = (value: unknown, length: number) =>
  Array.isArray(value) &&
  value.length === length &&
  value.every((n) => typeof n === 'number');

/** A stored game of an older or corrupt shape is dropped rather than crashing the page. */
function isGame(value: unknown): value is game.TimerGame {
  const g = value as game.TimerGame | null;
  return (
    !!g &&
    Array.isArray(g.players) &&
    g.players.length > 0 &&
    isNumbers(g.totals, g.players.length) &&
    isNumbers(g.turns, g.players.length) &&
    typeof g.turnMs === 'number' &&
    Array.isArray(g.history) &&
    g.current >= 0 &&
    g.current < g.players.length
  );
}

function read(): game.TimerGame | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isGame(stored) ? stored : null;
  } catch {
    return null;
  }
}

function write(value: game.TimerGame | null) {
  if (value) localStorage.setItem(KEY, JSON.stringify(value));
  else localStorage.removeItem(KEY);
}

/**
 * The Turn timer's game, kept on the phone: closing and reopening the App brings it back.
 * `now` ticks to repaint; the times come from timestamps, so they are right after a lock.
 */
export function useTurnTimer(onLimit: () => void) {
  const [state, setState] = useState<game.TimerGame | null>(read);
  const [now, setNow] = useState(() => Date.now());
  const limitRef = useRef(onLimit);
  limitRef.current = onLimit;

  // The latest game, so an action reads it and writes to the phone once, outside any updater.
  const stateRef = useRef(state);
  stateRef.current = state;

  const update = useCallback(
    (change: (current: game.TimerGame, at: number) => game.TimerGame) => {
      const current = stateRef.current;
      if (!current) return;
      const at = Date.now();
      const next = change(current, at);
      stateRef.current = next;
      write(next);
      setState(next);
      setNow(at);
    },
    [],
  );

  const running = !!state && !state.finished;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, TICK_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running]);

  const shouldRing = !!state && !state.rang && game.limitReached(state, now);
  useEffect(() => {
    if (!shouldRing) return;
    limitRef.current();
    update((current) => game.markRang(current));
  }, [shouldRing, update]);

  return {
    state,
    now,
    start: (setup: TimerSetup) => {
      const next = game.startGame(setup, Date.now());
      write(next);
      setState(next);
      setNow(Date.now());
    },
    endTurn: () => update(game.endTurn),
    skip: () => update(game.skipPlayer),
    pause: () => update(game.pause),
    resume: () => update(game.resume),
    undo: () => update(game.undo),
    finish: () => update(game.finish),
    reset: () => {
      write(null);
      setState(null);
    },
  };
}
