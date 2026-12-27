import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETUP, roll, startDice } from './rolls';
import { readDice, writeDice } from './storage';

describe('storage', () => {
  beforeEach(() => localStorage.clear());

  it('reads back what was written', () => {
    const game = roll(startDice(DEFAULT_SETUP), () => 0.3);
    writeDice({ setup: DEFAULT_SETUP, game, style: 'wood' });
    expect(readDice().game).toEqual(game);
  });

  it('drops a stored game with a corrupt history but keeps the setup', () => {
    const game = roll(startDice(DEFAULT_SETUP), () => 0.3);
    const setup = { ...DEFAULT_SETUP, fair: false };
    localStorage.setItem(
      'meeple.dice',
      JSON.stringify({ setup, game: { ...game, history: [null] } }),
    );
    expect(readDice()).toEqual({ setup, game: null, style: 'wood' });
  });

  it('starts from the default when nothing is stored or the data is not JSON', () => {
    expect(readDice()).toEqual({
      setup: DEFAULT_SETUP,
      game: null,
      style: 'wood',
    });
    localStorage.setItem('meeple.dice', '{oops');
    expect(readDice()).toEqual({
      setup: DEFAULT_SETUP,
      game: null,
      style: 'wood',
    });
  });
});

describe('storage of the dice style', () => {
  beforeEach(() => localStorage.clear());

  it('remembers the style and falls back to wood for an unknown one', () => {
    writeDice({ setup: DEFAULT_SETUP, game: null, style: 'ink' });
    expect(readDice().style).toBe('ink');
    localStorage.setItem('meeple.dice', JSON.stringify({ style: 'neon' }));
    expect(readDice().style).toBe('wood');
  });
});
