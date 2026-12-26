import { useCallback, useEffect, useRef, useState } from 'react';
import type { YearGoal } from '@cockpit-app/year-goals-data-access';

interface Standing {
  achieved: boolean;
  successfulMonths: number;
}

/** What a goal's standing was last time, by id, with the year it belongs to. */
interface Seen {
  year: number;
  standings: Map<string, Standing>;
}

/** The words of the banner when `goal` has just got further than `before`, else null. */
function reachedMessage(goal: YearGoal, before: Standing): string | null {
  if (goal.dropped) return null;
  if (goal.type === 'counter' || goal.type === 'steps') {
    return !before.achieved && goal.achieved
      ? `Goal reached: ${goal.name}`
      : null;
  }
  return (goal.successful_months ?? 0) > before.successfulMonths
    ? `Month succeeded: ${goal.name}`
    : null;
}

/**
 * Tells when a goal was reached, or a month of a monthly goal succeeded, while
 * the User is on the page: the first data of a year only sets the baseline, so
 * a reload never celebrates again. Returns the banner's words (null when there
 * is nothing to celebrate) and what to call when the celebration is over.
 * Pass the query's data as it is: undefined while loading.
 */
export function useReachedGoal(
  goals: YearGoal[] | undefined,
  year: number,
): [message: string | null, clear: () => void] {
  const seen = useRef<Seen | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!goals) return;
    const before = seen.current?.year === year ? seen.current.standings : null;
    if (before) {
      for (const goal of goals) {
        const standing = before.get(goal.id);
        const text = standing && reachedMessage(goal, standing);
        if (text) {
          setMessage(text);
          break;
        }
      }
    }
    seen.current = {
      year,
      standings: new Map(
        goals.map((g) => [
          g.id,
          { achieved: g.achieved, successfulMonths: g.successful_months ?? 0 },
        ]),
      ),
    };
  }, [goals, year]);

  const clear = useCallback(() => setMessage(null), []);
  return [message, clear];
}
