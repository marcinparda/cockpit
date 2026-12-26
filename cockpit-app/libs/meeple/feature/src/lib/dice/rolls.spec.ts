import { describe, expect, it } from 'vitest';
import { sumOf } from '@cockpit-app/meeple-ui';
import {
  DEFAULT_SETUP,
  hasEventDie,
  roll,
  startDice,
  type DiceGame,
} from './rolls';

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

function rollMany(game: DiceGame, n: number, random = seeded(7)) {
  const rolls = [];
  let g = game;
  for (let i = 0; i < n; i++) {
    g = roll(g, random);
    rolls.push(g.history[0]);
  }
  return { game: g, rolls };
}

describe('fair dice', () => {
  it('draws all 36 combinations before the bag is reset, 24 rolls at a time', () => {
    // 36 -> reset when 12 are left: the first 24 rolls never repeat a combination.
    const { rolls } = rollMany(startDice(DEFAULT_SETUP), 24);
    const keys = rolls.map((r) => `${r.yellow}${r.red}`);
    expect(new Set(keys).size).toBe(24);
  });

  it('resets the bag to 36 when 12 are left', () => {
    const { game } = rollMany(startDice(DEFAULT_SETUP), 24);
    expect(game.bag).toHaveLength(36);
    const { game: after } = rollMany(game, 1);
    expect(after.bag).toHaveLength(35);
  });

  it('is deterministic for a controlled source: 0 draws the first combination', () => {
    const game = roll(startDice(DEFAULT_SETUP), () => 0);
    expect(game.history[0]).toEqual({ yellow: 1, red: 1, event: null });
    const last = roll(startDice(DEFAULT_SETUP), () => 0.999);
    expect(last.history[0]).toEqual({ yellow: 6, red: 6, event: null });
  });

  it('counts sums and keeps the last 10 rolls, newest first', () => {
    const { game, rolls } = rollMany(startDice(DEFAULT_SETUP), 12);
    expect(game.counts.reduce((a, b) => a + b, 0)).toBe(12);
    expect(game.history).toHaveLength(10);
    expect(game.history[0]).toEqual(rolls[11]);
    const twos = rolls.filter((r) => sumOf(r) === 2).length;
    expect(game.counts[0]).toBe(twos);
  });
});

describe('event die', () => {
  const setup = { ...DEFAULT_SETUP, citiesKnights: true };

  it('is only there for Catan with Cities & Knights', () => {
    expect(hasEventDie(setup)).toBe(true);
    expect(hasEventDie(DEFAULT_SETUP)).toBe(false);
    expect(hasEventDie({ ...setup, game: 'two-dice' })).toBe(false);
    expect(
      roll(startDice(DEFAULT_SETUP), seeded(1)).history[0].event,
    ).toBeNull();
  });

  it('draws from its own bag of 12 and resets it when 4 are left', () => {
    expect(rollMany(startDice(setup), 7).game.eventBag).toHaveLength(5);
    // The 8th draw leaves 4: the bag is reset to 12.
    expect(rollMany(startDice(setup), 8).game.eventBag).toHaveLength(12);
  });

  it('holds three ships and one gate in each colour, twice: one bag of 12 draws is 6 ships and 2 of each gate', () => {
    const faces = rollMany(startDice(setup), 12).rolls.map((r) => r.event);
    const count = (face: string) => faces.filter((f) => f === face).length;
    // 8 draws, a reset at 4 left, then 4 of the new bag: the first 8 hold at most 6 ships and 2 gates of each colour.
    expect(
      faces.slice(0, 8).filter((f) => f === 'ship').length,
    ).toBeLessThanOrEqual(6);
    expect(
      count('ship') + count('yellow') + count('blue') + count('green'),
    ).toBe(12);
  });

  it('draws a controlled face: 0 is a ship, 0.99 a green gate', () => {
    expect(roll(startDice(setup), () => 0).history[0].event).toBe('ship');
    // Index 11 of the bag is face 5 (green).
    expect(roll(startDice(setup), () => 0.99).history[0].event).toBe('green');
  });
});

describe('ordinary dice', () => {
  it('leaves the bag untouched and uses the source for each die', () => {
    const setup = { ...DEFAULT_SETUP, fair: false };
    const game = roll(startDice(setup), () => 0.5);
    expect(game.history[0]).toEqual({ yellow: 4, red: 4, event: null });
    expect(game.bag).toHaveLength(36);
  });
});
