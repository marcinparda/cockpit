import { useCallback, useEffect, useRef, useState } from 'react';
import type { TimerSetup } from '@cockpit-app/meeple-ui';
import * as game from './game';

const KEY = 'meeple.timer';
const TICK_MS = 250;

function read(): game.TimerGame | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return stored && Array.isArray(stored.players) ? stored : null;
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

  const update = useCallback(
    (change: (current: game.TimerGame, at: number) => game.TimerGame) => {
      setState((current) => {
        if (!current) return current;
        const next = change(current, Date.now());
        write(next);
        return next;
      });
      setNow(Date.now());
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
