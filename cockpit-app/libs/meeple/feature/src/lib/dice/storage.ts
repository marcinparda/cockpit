import type { DiceSetup } from '@cockpit-app/meeple-ui';
import { DEFAULT_SETUP, type DiceGame } from './rolls';

const KEY = 'meeple.dice';

/** What stays on the phone: the last setup, and the game in progress, if any. */
export interface StoredDice {
  setup: DiceSetup;
  game: DiceGame | null;
}

const isBag = (v: unknown, size: number): v is number[] =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.length <= size &&
  v.every((n) => Number.isInteger(n) && n >= 0 && n < size);

function parseSetup(v: unknown): DiceSetup {
  const s = (v ?? {}) as Partial<DiceSetup>;
  return {
    game: s.game === 'two-dice' ? 'two-dice' : 'catan',
    citiesKnights: s.citiesKnights === true,
    fair: s.fair !== false,
  };
}

function parseGame(v: unknown): DiceGame | null {
  if (!v || typeof v !== 'object') return null;
  const g = v as Partial<DiceGame>;
  if (
    !isBag(g.bag, 36) ||
    !isBag(g.eventBag, 12) ||
    !Array.isArray(g.history) ||
    !Array.isArray(g.counts) ||
    g.counts.length !== 11
  )
    return null;
  return {
    setup: parseSetup(g.setup),
    bag: g.bag,
    eventBag: g.eventBag,
    history: g.history,
    counts: g.counts,
  };
}

export function readDice(): StoredDice {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { setup: parseSetup(stored.setup), game: parseGame(stored.game) };
  } catch {
    return { setup: DEFAULT_SETUP, game: null };
  }
}

export function writeDice(stored: StoredDice) {
  localStorage.setItem(KEY, JSON.stringify(stored));
}
