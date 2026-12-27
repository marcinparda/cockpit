import { describe, expect, it } from 'vitest';
import { formatLeft, maxSpies } from './spyShared';

describe('maxSpies', () => {
  it('keeps spies fewer than half of the players', () => {
    expect([3, 4, 5, 6, 7, 8, 100].map(maxSpies)).toEqual([
      1, 1, 2, 2, 3, 3, 49,
    ]);
  });
});

describe('formatLeft', () => {
  it('shows minutes and seconds, rounding up, never below zero', () => {
    expect(formatLeft(61_000)).toBe('1:01');
    expect(formatLeft(59_001)).toBe('1:00');
    expect(formatLeft(-5)).toBe('0:00');
  });
});
