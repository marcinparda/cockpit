import { useState } from 'react';
import { Button } from '@cockpit-app/shared-react-ui';
import {
  useGoalYears,
  useYearGoalMutations,
  useYearGoals,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { formatValue, goalFormat, parseValue, targetText } from './goals';
import { hasTarget } from './goalTypes';

const SELECT_CLASS =
  'border-input bg-background focus-visible:ring-ring h-11 rounded-md border px-3 text-base focus-visible:ring-2 focus-visible:outline-none';
const FIELD_CLASS = 'bg-background h-11 w-28 rounded-md border px-3';

interface CopyGoalsProps {
  /** The year the goals are copied into. */
  year: number;
  /** Goals the year already has: copying adds to them. */
  existing: YearGoal[];
}

/** Plan a year from an earlier one: choose its goals, change their targets, copy. */
export function CopyGoals({ year, existing }: CopyGoalsProps) {
  const { data: years = [] } = useGoalYears();
  const earlier = years.filter((y) => y < year);
  const [asked, setAsked] = useState<number | null>(null);
  if (earlier.length === 0) return null;
  const from = asked !== null && earlier.includes(asked) ? asked : earlier[0];

  return (
    <section aria-label="Copy goals" className="flex flex-col gap-2">
      <h2 className="text-muted-foreground text-sm font-semibold">
        Copy goals from an earlier year
      </h2>
      <div className="flex items-center gap-2">
        <label htmlFor="copy-from" className="text-sm font-medium">
          Copy from
        </label>
        <select
          id="copy-from"
          value={from}
          onChange={(event) => setAsked(Number(event.target.value))}
          className={SELECT_CLASS}
        >
          {earlier.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
      <CopyChoice
        key={`${from}-${year}`}
        from={from}
        to={year}
        existing={existing}
      />
    </section>
  );
}

interface CopyChoiceProps {
  from: number;
  to: number;
  existing: YearGoal[];
}

function CopyChoice({ from, to, existing }: CopyChoiceProps) {
  const { data: goals = [] } = useYearGoals(from);
  const { copyGoals } = useYearGoalMutations();
  // Every goal is chosen at first; what the User changed is kept by goal id.
  const [unchosen, setUnchosen] = useState<Set<string>>(new Set());
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);

  const chosen = goals.filter((g) => !unchosen.has(g.id));
  const taken = new Set(existing.map((g) => g.name.trim().toLowerCase()));
  const same = chosen.filter((g) => taken.has(g.name.trim().toLowerCase()));
  const targetOf = (goal: YearGoal) =>
    targets[goal.id] ?? formatValue(goal.target, goalFormat(goal));

  const toggle = (goal: YearGoal) =>
    setUnchosen((current) => {
      const next = new Set(current);
      if (!next.delete(goal.id)) next.add(goal.id);
      return next;
    });

  async function copy() {
    setFailed(false);
    setCopied(null);
    const payload = [];
    for (const goal of chosen) {
      if (!hasTarget(goal.type)) {
        payload.push({ goal_id: goal.id });
        continue;
      }
      const target = parseValue(targetOf(goal), goalFormat(goal));
      if (target === null || target === undefined || target < 0) {
        setProblem(`Check the target of ${goal.name}.`);
        return;
      }
      payload.push({ goal_id: goal.id, target });
    }
    setProblem(null);
    try {
      await copyGoals.mutateAsync({
        from_year: from,
        to_year: to,
        goals: payload,
      });
      setCopied(payload.length);
      // Nothing stays chosen, so a second tap can't copy the same goals again.
      setUnchosen(new Set(goals.map((g) => g.id)));
      setTargets({});
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-y">
        {goals.map((goal) => (
          <li key={goal.id} className="flex items-center gap-3 py-2">
            <input
              id={`copy-${goal.id}`}
              type="checkbox"
              className="size-5"
              checked={!unchosen.has(goal.id)}
              onChange={() => toggle(goal)}
            />
            <label htmlFor={`copy-${goal.id}`} className="flex-1">
              <span className="font-medium">{goal.name}</span>
              <span className="text-muted-foreground block text-sm">
                {targetText(goal)}
              </span>
            </label>
            {hasTarget(goal.type) && (
              <input
                aria-label={`Target of ${goal.name}`}
                value={targetOf(goal)}
                disabled={unchosen.has(goal.id)}
                onChange={(event) =>
                  setTargets((current) => ({
                    ...current,
                    [goal.id]: event.target.value,
                  }))
                }
                className={FIELD_CLASS}
              />
            )}
          </li>
        ))}
      </ul>
      {same.length > 0 && (
        <p role="status" className="text-sm text-amber-600">
          {to} already has {same.map((g) => g.name).join(', ')}. Copying adds
          another goal with the same name.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      )}
      {failed && (
        <p role="alert" className="text-destructive text-sm">
          The goals could not be copied. Try again.
        </p>
      )}
      {copied !== null && (
        <p role="status" className="text-sm">
          Copied {copied} {copied === 1 ? 'goal' : 'goals'} into {to}.
        </p>
      )}
      <Button
        type="button"
        className="h-11 self-start"
        disabled={chosen.length === 0 || copyGoals.isPending}
        onClick={() => void copy()}
      >
        Copy {chosen.length} {chosen.length === 1 ? 'goal' : 'goals'} into {to}
      </Button>
    </div>
  );
}
