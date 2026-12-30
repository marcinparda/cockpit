import { describe, expect, it } from 'vitest';
import { formatTime } from './narratorTime';

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [6.9, '0:06'],
    [82, '1:22'],
    [760, '12:40'],
    [3725, '1:02:05'],
    [-4, '0:00'],
  ])('shows %s seconds as %s', (seconds, text) => {
    expect(formatTime(seconds)).toBe(text);
  });
});
