import {
  maxSpies,
  MIN_SPY_PLAYERS,
  type SpySetup,
} from '@cockpit-app/meeple-ui';
import { CATEGORIES, WORDS } from './words';
import type { SpyRound, SpyStored } from './round';

const KEY = 'meeple.spy';

const isInt = (v: unknown): v is number => Number.isInteger(v);

export const DEFAULT_CATEGORIES = [...CATEGORIES];

function parseSetup(v: unknown): SpySetup | null {
  const s = (v ?? {}) as Partial<SpySetup>;
  if (
    !isInt(s.players) ||
    s.players < MIN_SPY_PLAYERS ||
    !isInt(s.spies) ||
    s.spies < 1 ||
    s.spies > maxSpies(s.players) ||
    !Array.isArray(s.categories)
  )
    return null;
  const categories = s.categories.filter((c) => CATEGORIES.includes(c));
  if (categories.length === 0) return null;
  const minutes =
    typeof s.timerMinutes === 'number' && s.timerMinutes > 0
      ? s.timerMinutes
      : null;
  return {
    players: s.players,
    spies: s.spies,
    categories,
    hint: s.hint === true,
    timerMinutes: minutes,
  };
}

function parseRound(v: unknown): SpyRound | null {
  const r = (v ?? {}) as Partial<SpyRound>;
  const setup = parseSetup(r.setup);
  if (
    !setup ||
    typeof r.word !== 'string' ||
    typeof r.category !== 'string' ||
    !(WORDS[r.category] ?? []).includes(r.word) ||
    !Array.isArray(r.spies) ||
    r.spies.length !== setup.spies ||
    !r.spies.every((i) => isInt(i) && i >= 0 && i < setup.players) ||
    !isInt(r.starter) ||
    r.starter < 0 ||
    r.starter >= setup.players ||
    !isInt(r.turn) ||
    r.turn < 0 ||
    r.turn >= setup.players ||
    (r.phase !== 'pass' && r.phase !== 'discuss' && r.phase !== 'reveal') ||
    (r.endsAt !== null && typeof r.endsAt !== 'number')
  )
    return null;
  return {
    setup,
    word: r.word,
    category: r.category,
    spies: r.spies,
    starter: r.starter,
    turn: r.turn,
    phase: r.phase,
    endsAt: r.endsAt,
  };
}

export function readSpy(): SpyStored {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return {
      setup: parseSetup(stored.setup),
      round: parseRound(stored.round),
      used: Array.isArray(stored.used)
        ? stored.used.filter((w: unknown) => typeof w === 'string')
        : [],
    };
  } catch {
    return { setup: null, round: null, used: [] };
  }
}

export function writeSpy(stored: SpyStored) {
  localStorage.setItem(KEY, JSON.stringify(stored));
}
