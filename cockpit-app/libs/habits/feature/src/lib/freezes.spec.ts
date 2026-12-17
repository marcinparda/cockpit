import { describe, expect, it } from 'vitest';
import { createFreezeMock } from '@cockpit-app/habits-data-access/testing';
import {
  dayCount,
  formatFreezeRange,
  freezeCounts,
  freezeOn,
  freezeStatus,
  frozenDays,
  sortFreezes,
} from './freezes';

const TODAY = '2026-12-16';
const f = (start: string, end: string, extra = {}) =>
  createFreezeMock({ start_date: start, end_date: end, ...extra });

describe('freezes', () => {
  it('classifies a freeze as active, upcoming or past', () => {
    expect(freezeStatus(f('2026-12-16', '2026-12-16'), TODAY)).toBe('active');
    expect(freezeStatus(f('2026-12-10', '2026-12-20'), TODAY)).toBe('active');
    expect(freezeStatus(f('2026-12-17', '2026-12-20'), TODAY)).toBe('upcoming');
    expect(freezeStatus(f('2026-12-01', '2026-12-15'), TODAY)).toBe('past');
  });

  it('sorts active, then upcoming soonest first, then past most recent first', () => {
    const past1 = f('2026-11-01', '2026-11-05');
    const past2 = f('2026-12-01', '2026-12-05');
    const up1 = f('2026-12-30', '2027-01-02');
    const up2 = f('2026-12-20', '2026-12-22');
    const active = f('2026-12-15', '2026-12-17');
    expect(
      sortFreezes([past1, up1, past2, active, up2], TODAY).map((x) => x.id),
    ).toEqual([active, up2, up1, past2, past1].map((x) => x.id));
  });

  it('counts freezes by status', () => {
    expect(
      freezeCounts(
        [
          f('2026-12-16', '2026-12-16'),
          f('2026-12-20', '2026-12-21'),
          f('2026-01-01', '2026-01-02'),
        ],
        TODAY,
      ),
    ).toEqual({ active: 1, upcoming: 1, past: 1 });
  });

  it('finds the freeze covering a habit on a day, the longest one when they overlap', () => {
    const short = f('2026-12-15', '2026-12-17', { habit_ids: ['a'] });
    const long = f('2026-12-10', '2026-12-30', { habit_ids: ['a'] });
    const other = f('2026-12-15', '2026-12-17', { habit_ids: ['b'] });
    expect(freezeOn([short, long, other], 'a', TODAY)).toBe(long);
    expect(freezeOn([short, long, other], 'b', TODAY)).toBe(other);
    expect(freezeOn([short], 'a', '2026-12-18')).toBeUndefined();
  });

  it('lists the frozen days of a habit clipped to a range', () => {
    const days = frozenDays(
      [f('2026-12-14', '2026-12-18', { habit_ids: ['a'] })],
      'a',
      '2026-12-16',
      '2026-12-31',
    );
    expect([...days]).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
  });

  it('counts days inclusively, 0 for an end before the start', () => {
    expect(dayCount('2026-12-16', '2026-12-16')).toBe(1);
    expect(dayCount('2026-12-16', '2026-12-22')).toBe(7);
    expect(dayCount('2026-12-16', '2026-12-15')).toBe(0);
  });

  it('formats a range', () => {
    expect(formatFreezeRange('2026-12-16', '2026-12-16')).toBe('Dec 16');
    expect(formatFreezeRange('2026-12-16', '2026-12-20')).toBe(
      'Dec 16 – Dec 20',
    );
  });
});
