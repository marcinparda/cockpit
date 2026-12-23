import { describe, expect, it } from 'vitest';
import { dateKeyInTimeZone, todayIn } from './today';

const NOW = new Date('2026-12-16T23:30:00Z');

describe('todayIn', () => {
  it('uses the date in the given timezone, not UTC', () => {
    expect(dateKeyInTimeZone(NOW, 'UTC')).toBe('2026-12-16');
    expect(dateKeyInTimeZone(NOW, 'Europe/Warsaw')).toBe('2026-12-17');
    expect(dateKeyInTimeZone(NOW, 'America/Los_Angeles')).toBe('2026-12-16');
  });

  it('reads the saved timezone', () => {
    expect(todayIn('Europe/Warsaw', NOW)).toBe('2026-12-17');
    expect(todayIn('Pacific/Kiritimati', NOW)).toBe('2026-12-17');
  });

  it('falls back to the device timezone when none or an unknown one is saved', () => {
    const device = todayIn(undefined, NOW);
    expect(todayIn(null, NOW)).toBe(device);
    expect(todayIn('Not/AZone', NOW)).toBe(device);
  });
});
