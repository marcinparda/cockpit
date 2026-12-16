import type { HabitReport } from '@cockpit-app/habits-data-access';
import { parseDateKey } from '@cockpit-app/habits-ui';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** `Dec 1` */
export function formatDay(key: string): string {
  const d = parseDateKey(key);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** `Dec 1–14, 2026`, `Nov 20 – Dec 14, 2026`, `Dec 20, 2025 – Jan 3, 2026` or `Dec 1, 2026`. */
export function formatRange(from: string, to: string): string {
  const a = parseDateKey(from);
  const b = parseDateKey(to);
  if (from === to) return `${formatDay(to)}, ${b.getFullYear()}`;
  if (a.getFullYear() !== b.getFullYear()) {
    return `${formatDay(from)}, ${a.getFullYear()} – ${formatDay(to)}, ${b.getFullYear()}`;
  }
  if (a.getMonth() !== b.getMonth()) {
    return `${formatDay(from)} – ${formatDay(to)}, ${b.getFullYear()}`;
  }
  return `${formatDay(from)}–${b.getDate()}, ${b.getFullYear()}`;
}

export function formatPercent(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

/** `+6`, `−2`, `±0` */
function formatSigned(n: number): string {
  if (n === 0) return '±0';
  return `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
}

/** `+6 pp`, `−2 pp`, `±0 pp` */
export function formatPp(change: number): string {
  return `${formatSigned(change)} pp`;
}

/** `+1`, `−2`, `±0`, or `new` when nothing was due before. */
export function formatChange(row: { change: number | null; is_new: boolean }) {
  if (row.is_new || row.change === null) return 'new';
  return formatSigned(row.change);
}

/** `9 perfect days`, `1 perfect day` */
export function formatPerfectDays(n: number): string {
  return `${n} perfect ${n === 1 ? 'day' : 'days'}`;
}

/** `total 28 · avg 2.0 · 10 days at target`: average and target parts only when they exist. */
export function formatNumbersLine(n: HabitReport['numbers'][number]): string {
  const parts = [`total ${formatNumber(n.total)}`];
  if (n.average !== null) parts.push(`avg ${n.average.toFixed(1)}`);
  if (n.days_at_target !== null)
    parts.push(`${n.days_at_target} days at target`);
  return parts.join(' · ');
}

/** `streak 4, best 6, broken 3/2, frozen 2`: best only when above the streak, broken only when a streak ended, frozen only when a Period was frozen. */
export function formatStreak(
  streak: NonNullable<HabitReport['habits'][number]['streak']>,
): string {
  const parts = [`streak ${streak.current}`];
  if (streak.best > streak.current) parts.push(`best ${streak.best}`);
  if (streak.broken.length > 0) parts.push(`broken ${streak.broken.join('/')}`);
  if (streak.frozen > 0) parts.push(`frozen ${streak.frozen}`);
  return parts.join(', ');
}

/** A number without trailing zeros: `28`, `2.5`. */
export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function journalMarkdown(block: HabitReport['journal'][number]): string {
  return [
    `**${block.name}**`,
    ...block.entries.map((e) => `- ${formatDay(e.date)}: ${e.text}`),
  ].join('\n');
}

export function reportMarkdown(report: HabitReport): string {
  const { summary } = report;
  const lines = [
    `### Habits · ${formatRange(report.from_date, report.to_date)}`,
  ];

  const headline = [
    `Completion ${formatPercent(summary.rate)} (${summary.done}/${summary.due})`,
  ];
  if (summary.change_pp !== null) headline.push(formatPp(summary.change_pp));
  headline.push(formatPerfectDays(summary.perfect_days));
  lines.push(headline.join(' · '), '');

  for (const h of report.habits) {
    const parts = [`${h.name}: ${h.done}/${h.due} (${formatChange(h)})`];
    if (h.streak) parts.push(formatStreak(h.streak));
    lines.push(`- ${parts.join(' · ')}`);
  }

  if (report.numbers.length > 0) {
    lines.push('', '#### Numbers');
    for (const n of report.numbers) {
      lines.push(
        `- ${n.name}${n.unit ? ` (${n.unit})` : ''}: ${formatNumbersLine(n)}`,
      );
    }
  }

  const journal = report.journal.filter((b) => b.entries.length > 0);
  if (journal.length > 0) {
    lines.push('', '#### Journal');
    journal.forEach((b, i) => {
      if (i > 0) lines.push('');
      lines.push(journalMarkdown(b));
    });
  }

  return lines.join('\n');
}
