import { describe, expect, it } from 'vitest';
import { defaultPlayers, formatTime } from './timerShared';

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [-5, '0:00'],
    [65_900, '1:05'],
    [3_600_000 + 61_000, '1:01:01'],
  ])('shows %i ms as %s', (ms, text) => {
    expect(formatTime(ms)).toBe(text);
  });
});

describe('defaultPlayers', () => {
  it('names players in order, with a colour each', () => {
    const players = defaultPlayers(8);

    expect(players.map((p) => p.name)).toEqual(
      Array.from({ length: 8 }, (_, i) => `Player ${i + 1}`),
    );
    expect(new Set(players.map((p) => p.color)).size).toBe(8);
  });
});
