import { describe, expect, it } from 'vitest';
import { parseReportPeriod } from './reportPeriod';

const today = '2026-12-14';
const parse = (query: string) =>
  parseReportPeriod(new URLSearchParams(query), today);

describe('parseReportPeriod', () => {
  it('reads a valid from and to', () => {
    expect(parse('from=2026-11-01&to=2026-11-30')).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
  });

  it('defaults to the 1st of the month through today when params are missing', () => {
    expect(parse('')).toEqual({ from: '2026-12-01', to: today });
    expect(parse('from=2026-11-01')).toEqual({ from: '2026-12-01', to: today });
  });

  it.each([
    'from=abc&to=2026-12-01',
    'from=2026-02-30&to=2026-03-01',
    'from=2026-12-10&to=2026-12-01',
    'from=2026-12-01&to=2026-12-15',
  ])('falls back on invalid params (%s)', (query) => {
    expect(parse(query)).toEqual({ from: '2026-12-01', to: today });
  });
});
