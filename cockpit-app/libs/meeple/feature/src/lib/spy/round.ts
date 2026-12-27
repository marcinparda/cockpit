import { type SpySetup } from '@cockpit-app/meeple-ui';
import { WORDS } from './words';

type SpyPhase = 'pass' | 'discuss' | 'reveal';

export interface SpyRound {
  setup: SpySetup;
  word: string;
  category: string;
  /** Zero-based indexes of the spies. */
  spies: number[];
  starter: number;
  /** Which player gets the phone next (while phase is `pass`). */
  turn: number;
  phase: SpyPhase;
  /** When the discussion timer rings (epoch ms), or null. */
  endsAt: number | null;
}

/** What is stored on the phone: the setup, the round, and the words used so far. */
export interface SpyStored {
  setup: SpySetup | null;
  round: SpyRound | null;
  used: string[];
}

const pick = <T>(items: T[], random: () => number): T =>
  items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/**
 * Draws a word of the chosen categories that was not used yet. When the categories run
 * out, their words are free again (the other categories' used words stay as they are).
 */
export function drawWord(
  categories: string[],
  used: string[],
  random: () => number,
): { word: string; category: string; used: string[] } {
  const all = categories.flatMap((category) =>
    (WORDS[category] ?? []).map((word) => ({ word, category })),
  );
  const chosen = new Set(all.map((entry) => entry.word));
  let kept = used;
  let fresh = all.filter((entry) => !used.includes(entry.word));
  if (fresh.length === 0) {
    kept = used.filter((word) => !chosen.has(word));
    fresh = all;
  }
  const entry = pick(fresh, random);
  return { ...entry, used: [...kept, entry.word] };
}

/** Starts a round: the word, who the spies are and who starts, all drawn with `random`. */
export function startRound(
  setup: SpySetup,
  used: string[],
  random: () => number,
  now: number,
): { round: SpyRound; used: string[] } {
  const drawn = drawWord(setup.categories, used, random);
  // A taken seat moves on to the next free one (spies are fewer than half of the players,
  // so one is always free); this never builds a list of every seat, whatever their number.
  const chosen = new Set<number>();
  while (chosen.size < setup.spies) {
    let seat = Math.floor(random() * setup.players);
    while (chosen.has(seat)) seat = (seat + 1) % setup.players;
    chosen.add(seat);
  }
  const spies = [...chosen].sort((a, b) => a - b);
  return {
    used: drawn.used,
    round: {
      setup,
      word: drawn.word,
      category: drawn.category,
      spies,
      starter: Math.floor(random() * setup.players),
      turn: 0,
      phase: 'pass',
      endsAt: null,
    },
  };
}
