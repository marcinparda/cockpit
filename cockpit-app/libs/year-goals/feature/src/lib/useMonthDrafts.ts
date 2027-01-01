import { useState, type FormEvent } from 'react';
import {
  useYearGoalMutations,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { tidyNumber } from '@cockpit-app/year-goals-ui';
import {
  amountTextInMonth,
  draftProblem,
  goalFormat,
  noteInMonth,
  parseValue,
} from './goals';

export interface Draft {
  amount: string;
  note: string;
}

/**
 * What the User typed in a month and didn't save yet, by goal. Kept when
 * saving fails; `reset` (a new month or year) clears it.
 */
export function useMonthDrafts(goals: YearGoal[], month: number) {
  const { setMonth } = useYearGoalMutations();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [failed, setFailed] = useState(false);
  const [invalid, setInvalid] = useState<Map<string, string>>(new Map());

  const draftOf = (goal: YearGoal): Draft =>
    drafts[goal.id] ?? {
      amount: amountTextInMonth(goal, month),
      note: noteInMonth(goal, month),
    };

  const change = (goal: YearGoal, patch: Partial<Draft>) => {
    setDrafts((current) => ({
      ...current,
      [goal.id]: { ...draftOf(goal), ...patch },
    }));
    setFailed(false);
  };

  const step = (goal: YearGoal, by: 1 | -1) => {
    const value = parseValue(draftOf(goal).amount, 'number') ?? 0;
    const next = Math.max(0, value + by);
    change(goal, { amount: next === 0 ? '' : String(tidyNumber(next)) });
  };

  const reset = () => {
    setDrafts({});
    setInvalid(new Map());
    setFailed(false);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const entries = Object.entries(drafts);
    const problems = new Map<string, string>();
    for (const [id, d] of entries) {
      const goal = goals.find((g) => g.id === id);
      const problem = goal && draftProblem(goal, d.amount, d.note);
      if (problem) problems.set(id, problem);
    }
    setInvalid(problems);
    if (problems.size > 0) return;

    const results = await Promise.allSettled(
      entries.map(([id, d]) => {
        const goal = goals.find((g) => g.id === id) as YearGoal;
        return setMonth.mutateAsync({
          id,
          month,
          amount: parseValue(d.amount, goalFormat(goal)) ?? null,
          note: d.note.trim() || null,
        });
      }),
    );
    const saved = new Set(
      entries
        .filter((_, i) => results[i].status === 'fulfilled')
        .map(([id]) => id),
    );
    setDrafts((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([id]) => !saved.has(id)),
      ),
    );
    setFailed(saved.size < entries.length);
  };

  return {
    draftOf,
    change,
    step,
    reset,
    save,
    failed,
    invalid,
    dirty: Object.keys(drafts).length > 0,
    saving: setMonth.isPending,
  };
}
