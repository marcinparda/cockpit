import { describe, expect, it } from 'vitest';
import type { HabitReport } from '@cockpit-app/habits-data-access';
import { formatRange, formatStreak, reportMarkdown } from './reportMarkdown';

const report: HabitReport = {
  from_date: '2026-12-01',
  to_date: '2026-12-14',
  previous_from_date: '2026-11-17',
  previous_to_date: '2026-11-30',
  summary: {
    done: 112,
    due: 144,
    rate: 112 / 144,
    previous_rate: 0.72,
    change_pp: 6,
    perfect_days: 9,
  },
  habits: [
    {
      habit_id: 'a',
      name: 'Run',
      icon: 'Running',
      done: 9,
      due: 13,
      rate: 9 / 13,
      previous_due: 13,
      change: 1,
      is_new: false,
      streak: { current: 4, best: 6, broken: [3], frozen: 0 },
    },
    {
      habit_id: 'b',
      name: 'Read',
      icon: 'Book',
      done: 12,
      due: 14,
      rate: 12 / 14,
      previous_due: 14,
      change: 0,
      is_new: false,
      streak: { current: 12, best: 12, broken: [], frozen: 0 },
    },
    {
      habit_id: 'c',
      name: 'Stretch',
      icon: 'Star',
      done: 2,
      due: 2,
      rate: 1,
      previous_due: 0,
      change: null,
      is_new: true,
      streak: null,
    },
  ],
  numbers: [
    {
      habit_id: 'd',
      name: 'Water',
      icon: 'Droplets',
      unit: 'l',
      total: 28,
      average: 2,
      days_at_target: 10,
    },
  ],
  journal: [
    {
      habit_id: 'e',
      name: 'Gratitude',
      icon: 'Smile',
      entries: [{ date: '2026-12-01', text: 'Sunshine' }],
    },
  ],
};

describe('reportMarkdown', () => {
  it('renders the whole report', () => {
    expect(reportMarkdown(report)).toBe(
      [
        '### Habits · Dec 1–14, 2026',
        'Completion 78% (112/144) · +6 pp · 9 perfect days',
        '',
        '- Run: 9/13 (+1) · streak 4, best 6, broken 3',
        '- Read: 12/14 (±0) · streak 12',
        '- Stretch: 2/2 (new)',
        '',
        '#### Numbers',
        '- Water (l): total 28 · avg 2.0 · 10 days at target',
        '',
        '#### Journal',
        '**Gratitude**',
        '- Dec 1: Sunshine',
      ].join('\n'),
    );
  });

  it('omits Numbers, Journal and the pp change when they do not apply', () => {
    const md = reportMarkdown({
      ...report,
      summary: { ...report.summary, change_pp: null, perfect_days: 1 },
      numbers: [],
      journal: [],
    });
    expect(md).not.toContain('Numbers');
    expect(md).not.toContain('Journal');
    expect(md).toContain('Completion 78% (112/144) · 1 perfect day');
  });
});

describe('formatRange', () => {
  it('spells out month and year changes', () => {
    expect(formatRange('2026-11-20', '2026-12-14')).toBe(
      'Nov 20 – Dec 14, 2026',
    );
    expect(formatRange('2025-12-20', '2026-01-03')).toBe(
      'Dec 20, 2025 – Jan 3, 2026',
    );
    expect(formatRange('2026-12-01', '2026-12-01')).toBe('Dec 1, 2026');
  });
});

describe('formatStreak', () => {
  it('adds frozen N only when N > 0', () => {
    expect(formatStreak({ current: 4, best: 6, broken: [], frozen: 2 })).toBe(
      'streak 4, best 6, frozen 2',
    );
    expect(formatStreak({ current: 4, best: 6, broken: [], frozen: 0 })).toBe(
      'streak 4, best 6',
    );
  });

  it('puts frozen after broken in the Markdown copy', () => {
    const md = reportMarkdown({
      ...report,
      habits: [
        {
          ...report.habits[0],
          streak: { current: 4, best: 6, broken: [3], frozen: 2 },
        },
      ],
    });
    expect(md).toContain('streak 4, best 6, broken 3, frozen 2');
  });
});
