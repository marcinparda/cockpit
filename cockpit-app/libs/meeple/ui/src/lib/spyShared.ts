export const MIN_SPY_PLAYERS = 3;

/** Spies must stay fewer than half of the players: 3-4 players allow 1, 5-6 allow 2, and so on. */
export const maxSpies = (players: number) => Math.ceil(players / 2) - 1;

/** What the host chose in setup; a new round starts with the same one. */
export interface SpySetup {
  players: number;
  spies: number;
  /** The word categories the words are drawn from. */
  categories: string[];
  /** Shows spies the word's category. */
  hint: boolean;
  /** The discussion timer in minutes, or null for none. */
  timerMinutes: number | null;
}

export const DEFAULT_SPY_SETUP: Omit<SpySetup, 'categories'> = {
  players: 4,
  spies: 1,
  hint: false,
  timerMinutes: null,
};

/** One-based name of a player, as the table says it. */
export const playerName = (index: number) => `Player ${index + 1}`;

/** The wall-clock time left, as `m:ss`. */
export function formatLeft(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
