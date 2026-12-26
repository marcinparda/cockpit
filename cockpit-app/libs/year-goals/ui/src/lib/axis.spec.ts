import { describe, expect, it } from 'vitest';
import { fitAxis } from './axis';

describe('fitAxis', () => {
  it('fits the axis to the values, so that small changes are visible', () => {
    const [low, high] = fitAxis([50, 55]);

    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(50);
    expect(high).toBeGreaterThan(55);
    expect(high - low).toBeLessThan(30);
  });

  it('never goes below zero', () => {
    expect(fitAxis([1, 2])[0]).toBe(0);
  });

  it('gives a single value some room', () => {
    const [low, high] = fitAxis([60]);

    expect(low).toBeLessThan(60);
    expect(high).toBeGreaterThan(60);
  });

  it('has a default for no values', () => {
    expect(fitAxis([])).toEqual([0, 1]);
  });
});
