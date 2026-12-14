import { describe, expect, it } from 'vitest';
import { scheduleLabel } from './scheduleLabel';

describe('scheduleLabel', () => {
  it.each([
    [1, 'Daily'],
    [7, 'Weekly'],
    [30, 'Monthly'],
    [3, 'Every 3 days'],
    [14, 'Every 14 days'],
  ])('labels %i days as %s', (days, label) => {
    expect(scheduleLabel(days)).toBe(label);
  });
});
