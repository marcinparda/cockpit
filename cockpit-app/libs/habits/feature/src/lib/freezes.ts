import type { StreakFreeze } from '@cockpit-app/habits-data-access';
import { addDays, parseDateKey } from '@cockpit-app/habits-ui';

export type FreezeStatus = 'active' | 'upcoming' | 'past';

export function freezeStatus(
  freeze: StreakFreeze,
  today: string,
): FreezeStatus {
  if (freeze.end_date < today) return 'past';
  if (freeze.start_date > today) return 'upcoming';
  return 'active';
}

/** Active first, then upcoming (soonest first), then past (most recent first). */
export function sortFreezes(
  freezes: StreakFreeze[],
  today: string,
): StreakFreeze[] {
  const rank: Record<FreezeStatus, number> = {
    active: 0,
    upcoming: 1,
    past: 2,
  };
  return [...freezes].sort((a, b) => {
    const byStatus =
      rank[freezeStatus(a, today)] - rank[freezeStatus(b, today)];
    if (byStatus !== 0) return byStatus;
    if (freezeStatus(a, today) === 'past') {
      return (
        b.end_date.localeCompare(a.end_date) ||
        b.start_date.localeCompare(a.start_date)
      );
    }
    return (
      a.start_date.localeCompare(b.start_date) ||
      a.end_date.localeCompare(b.end_date)
    );
  });
}

export function freezeCounts(freezes: StreakFreeze[], today: string) {
  const counts = { active: 0, upcoming: 0, past: 0 };
  for (const f of freezes) counts[freezeStatus(f, today)] += 1;
  return counts;
}

/** The freeze covering a Habit on a day; the one lasting longest when several do. */
export function freezeOn(
  freezes: StreakFreeze[],
  habitId: string,
  day: string,
): StreakFreeze | undefined {
  return freezes
    .filter(
      (f) =>
        f.habit_ids.includes(habitId) &&
        f.start_date <= day &&
        day <= f.end_date,
    )
    .sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
}

/** Every day in `from`..`to` frozen for a Habit. */
export function frozenDays(
  freezes: StreakFreeze[],
  habitId: string,
  from: string,
  to: string,
): Set<string> {
  const days = new Set<string>();
  for (const f of freezes) {
    if (!f.habit_ids.includes(habitId)) continue;
    const end = f.end_date < to ? f.end_date : to;
    for (
      let day = f.start_date > from ? f.start_date : from;
      day <= end;
      day = addDays(day, 1)
    ) {
      days.add(day);
    }
  }
  return days;
}

/** Days in the inclusive range, 0 when the end is before the start. */
export function dayCount(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  const ms = parseDateKey(end).getTime() - parseDateKey(start).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

function formatDay(key: string): string {
  return parseDateKey(key).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFreezeRange(start: string, end: string): string {
  return start === end
    ? formatDay(start)
    : `${formatDay(start)} – ${formatDay(end)}`;
}

/** `Dec 20`: the end day of a freeze as shown on a Today row. */
export function formatFreezeEnd(end: string): string {
  return formatDay(end);
}
