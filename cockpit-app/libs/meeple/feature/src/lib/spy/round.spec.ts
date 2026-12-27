import { describe, expect, it } from 'vitest';
import type { SpySetup } from '@cockpit-app/meeple-ui';
import { drawWord, startRound } from './round';
import { CATEGORIES, WORDS } from './words';

const setup = (change: Partial<SpySetup> = {}): SpySetup => ({
  players: 5,
  spies: 2,
  categories: ['Zwierzęta'],
  hint: false,
  timerMinutes: null,
  ...change,
});

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe('word list', () => {
  it('holds about 200 Polish words in several categories, none twice', () => {
    const all = Object.values(WORDS).flat();
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(5);
    expect(all.length).toBeGreaterThanOrEqual(190);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('startRound', () => {
  it('draws distinct spies within the players, and a starter within the players', () => {
    for (let seed = 1; seed < 40; seed++) {
      const { round } = startRound(setup(), [], seeded(seed), 0);
      expect(new Set(round.spies).size).toBe(2);
      expect(round.spies.every((i) => i >= 0 && i < 5)).toBe(true);
      expect(round.starter).toBeGreaterThanOrEqual(0);
      expect(round.starter).toBeLessThan(5);
      expect(round.phase).toBe('pass');
      expect(round.turn).toBe(0);
    }
  });

  it('is deterministic for a controlled source: 0 picks the first word and the first seats', () => {
    const { round } = startRound(setup(), [], () => 0, 0);
    expect(round.word).toBe(WORDS['Zwierzęta'][0]);
    expect(round.spies).toEqual([0, 1]);
    expect(round.starter).toBe(0);
  });

  it('draws the word from the chosen categories only', () => {
    for (let seed = 1; seed < 40; seed++) {
      const { round } = startRound(
        setup({ categories: ['Sport', 'Natura'] }),
        [],
        seeded(seed),
        0,
      );
      expect(['Sport', 'Natura']).toContain(round.category);
      expect(WORDS[round.category]).toContain(round.word);
    }
  });
});

describe('drawWord', () => {
  it('does not repeat a word until the chosen categories run out', () => {
    const random = seeded(3);
    let used: string[] = [];
    const seen: string[] = [];
    const size = WORDS['Sport'].length;
    for (let i = 0; i < size; i++) {
      const drawn = drawWord(['Sport'], used, random);
      seen.push(drawn.word);
      used = drawn.used;
    }
    expect(new Set(seen).size).toBe(size);

    const again = drawWord(['Sport'], used, random);
    expect(again.used).toEqual([again.word]);
  });

  it('keeps the used words of other categories when one runs out', () => {
    const used = [...WORDS['Sport'], 'pies'];
    const { used: next } = drawWord(['Sport'], used, () => 0);
    expect(next).toContain('pies');
    expect(next).toHaveLength(2);
  });
});

describe('startRound with many players', () => {
  it('draws the spies at once for a very large table', () => {
    const { round } = startRound(
      setup({ players: 5_000_000, spies: 2 }),
      [],
      seeded(5),
      0,
    );
    expect(round.spies).toHaveLength(2);
  });
});
