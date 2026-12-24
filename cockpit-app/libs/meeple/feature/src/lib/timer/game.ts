import type { TimerPlayer, TimerSetup } from '@cockpit-app/meeple-ui';

/**
 * The Turn timer's game, as plain data. Every time is derived from timestamps
 * (`turnStart`), never from counting ticks, so a locked phone or a background tab
 * can't make a clock drift, and a game stored on the phone resumes with the right times.
 */

/** What `undo` restores: the state just before a tap. */
interface Snapshot {
  current: number;
  totals: number[];
  turns: number[];
  turnMs: number;
  rang: boolean;
}

export interface TimerGame {
  /** In turn order. */
  players: TimerPlayer[];
  current: number;
  /** Finished turns' time per player, without the running turn. */
  totals: number[];
  /** Finished turns per player. */
  turns: number[];
  /** Time of the current turn up to the last pause (or turn start). */
  turnMs: number;
  /** When the current turn's clock last started running; null while paused. */
  turnStart: number | null;
  limitMs: number | null;
  /** The limit already rang in the current turn. */
  rang: boolean;
  finished: boolean;
  /** One entry per tap, newest last. */
  history: Snapshot[];
}

export function startGame(setup: TimerSetup, now: number): TimerGame {
  // The starting player goes first and the order wraps around from there.
  const { players, starting } = setup;
  const ordered = [...players.slice(starting), ...players.slice(0, starting)];
  return {
    players: ordered,
    current: 0,
    totals: ordered.map(() => 0),
    turns: ordered.map(() => 0),
    turnMs: 0,
    turnStart: now,
    limitMs: setup.limitMs,
    rang: false,
    finished: false,
    history: [],
  };
}

export function currentTurnMs(game: TimerGame, now: number): number {
  return game.turnMs + (game.turnStart === null ? 0 : now - game.turnStart);
}

/** A player's total time, counting the running turn for the active one. */
export function playerTotalMs(
  game: TimerGame,
  player: number,
  now: number,
): number {
  return (
    game.totals[player] +
    (player === game.current ? currentTurnMs(game, now) : 0)
  );
}

export function isPaused(game: TimerGame): boolean {
  return game.turnStart === null && !game.finished;
}

export function limitReached(game: TimerGame, now: number): boolean {
  return (
    game.limitMs !== null &&
    !game.finished &&
    currentTurnMs(game, now) >= game.limitMs
  );
}

function snapshot(game: TimerGame, now: number): Snapshot {
  return {
    current: game.current,
    totals: game.totals,
    turns: game.turns,
    turnMs: currentTurnMs(game, now),
    rang: game.rang,
  };
}

function passTurn(game: TimerGame, now: number, counted: boolean): TimerGame {
  const turnMs = currentTurnMs(game, now);
  const totals = game.totals.map((t, i) =>
    i === game.current ? t + turnMs : t,
  );
  const turns = game.turns.map((t, i) =>
    i === game.current && counted ? t + 1 : t,
  );
  return {
    ...game,
    totals,
    turns,
    current: (game.current + 1) % game.players.length,
    turnMs: 0,
    // A tap while paused hands the turn over and keeps the clock stopped.
    turnStart: game.turnStart === null ? null : now,
    rang: false,
    history: [...game.history, snapshot(game, now)],
  };
}

/** The tap: ends the active player's turn and starts the next player's clock. */
export function endTurn(game: TimerGame, now: number): TimerGame {
  return passTurn(game, now, true);
}

/** Passes the active player's turn without counting it as a turn. */
export function skipPlayer(game: TimerGame, now: number): TimerGame {
  return passTurn(game, now, false);
}

export function pause(game: TimerGame, now: number): TimerGame {
  if (game.turnStart === null) return game;
  return { ...game, turnMs: currentTurnMs(game, now), turnStart: null };
}

export function resume(game: TimerGame, now: number): TimerGame {
  if (game.turnStart !== null) return game;
  return { ...game, turnStart: now };
}

export function canUndo(game: TimerGame): boolean {
  return game.history.length > 0;
}

/** Takes back the last tap, restoring every time as it was just before it. */
export function undo(game: TimerGame, now: number): TimerGame {
  const last = game.history[game.history.length - 1];
  if (!last) return game;
  const running = game.turnStart !== null;
  return {
    ...game,
    current: last.current,
    totals: last.totals,
    turns: last.turns,
    turnMs: running ? 0 : last.turnMs,
    turnStart: running ? now - last.turnMs : null,
    rang: last.rang,
    history: game.history.slice(0, -1),
  };
}

/** Marks the limit as rung, so it rings once per turn. */
export function markRang(game: TimerGame): TimerGame {
  return { ...game, rang: true };
}

export function finish(game: TimerGame, now: number): TimerGame {
  const turnMs = currentTurnMs(game, now);
  const hasTurnTime = turnMs > 0;
  return {
    ...game,
    totals: game.totals.map((t, i) => (i === game.current ? t + turnMs : t)),
    turns: game.turns.map((t, i) =>
      i === game.current && hasTurnTime ? t + 1 : t,
    ),
    turnMs: 0,
    turnStart: null,
    finished: true,
  };
}

export interface PlayerSummary {
  name: string;
  color: string;
  totalMs: number;
  averageMs: number;
}

export function summarize(game: TimerGame): PlayerSummary[] {
  return game.players.map((p, i) => ({
    name: p.name,
    color: p.color,
    totalMs: game.totals[i],
    averageMs: game.turns[i] === 0 ? 0 : game.totals[i] / game.turns[i],
  }));
}
