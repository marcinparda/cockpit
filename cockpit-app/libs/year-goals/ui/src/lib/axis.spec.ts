import { describe, expect, it } from 'vitest';
import { clockOffset, fitAxis, offsetAxis } from './axis';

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

describe('clockOffset', () => {
  it('counts the minutes from the target on the clock face, across midnight', () => {
    expect(clockOffset(23 * 60 + 50, 0)).toBe(-10);
    expect(clockOffset(26, 0)).toBe(26);
    expect(clockOffset(5, 23 * 60 + 30)).toBe(35);
  });

  it('is a plain difference away from midnight', () => {
    expect(clockOffset(8 * 60, 8 * 60 + 30)).toBe(-30);
    expect(clockOffset(8 * 60 + 30, 8 * 60 + 30)).toBe(0);
  });
});

describe('offsetAxis', () => {
  it('fits the offsets and always shows the target', () => {
    const [low, high] = offsetAxis([-10, 26]);
    expect(low).toBeLessThan(-10);
    expect(high).toBeGreaterThan(26);
    expect(high - low).toBeLessThan(72);

    expect(offsetAxis([20, 30])[0]).toBeLessThanOrEqual(0);
    expect(offsetAxis([-20, -30])[1]).toBeGreaterThanOrEqual(0);
  });

  it('has a default for no values', () => {
    const [low, high] = offsetAxis([]);
    expect(low).toBeLessThan(high);
  });
});
