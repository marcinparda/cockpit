import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Input, LoadingFallback } from '@cockpit-app/shared-react-ui';
import {
  useYearGoalMutations,
  useYearGoals,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import {
  EmptyState,
  GoalReached,
  ProgressPop,
} from '@cockpit-app/year-goals-ui';
import {
  MONTH_NAMES,
  amountInMonth,
  amountTextInMonth,
  draftProblem,
  goalFormat,
  noteInMonth,
  parseValue,
  progressMonth,
  targetText,
} from './goals';
import { useReachedGoal } from './useReachedGoal';
import { useSelectedYear, YearSwitcher, yearQuery } from './selectedYear';

/** Phone tap targets: 44px below `md`, the usual size from `md` up. */
const TAP = 'size-11 md:size-9';
const FIELD = 'h-11 md:h-9';
const NONE: YearGoal[] = [];

interface Draft {
  amount: string;
  note: string;
}

export function MonthPage() {
  const today = new Date();
  const [year, selectYear] = useSelectedYear();
  const currentMonth = progressMonth(year, today);
  const { data, isLoading } = useYearGoals(year);
  const allGoals = data ?? NONE;
  const [reachedMessage, clearReached] = useReachedGoal(data, year);
  // Steps are ticked off on the goal's own page, not filled in per month.
  const goals = allGoals.filter((g) => g.type !== 'steps' && !g.dropped);
  const { setMonth } = useYearGoalMutations();

  const [month, setMonthNumber] = useState(currentMonth);
  // What the User typed and didn't save yet, by goal. Kept when saving fails.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [failed, setFailed] = useState(false);
  const [invalid, setInvalid] = useState<Map<string, string>>(new Map());

  if (isLoading) return <LoadingFallback />;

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
    change(goal, { amount: next === 0 ? '' : String(next) });
  };

  const goTo = (target: number) => {
    setMonthNumber(target);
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

  const dirty = Object.keys(drafts).length > 0;

  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      {reachedMessage && (
        <GoalReached
          key={reachedMessage}
          message={reachedMessage}
          onDone={clearReached}
        />
      )}
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Month</h1>
        <YearSwitcher
          year={year}
          onChange={(next) => {
            selectYear(next);
            setMonthNumber(progressMonth(next, today));
            setDrafts({});
            setInvalid(new Map());
            setFailed(false);
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            className={TAP}
            aria-label="Previous month"
            disabled={month <= 1}
            onClick={() => goTo(month - 1)}
          >
            ‹
          </Button>
          <p className="text-lg font-semibold" aria-live="polite">
            {MONTH_NAMES[month - 1]} {year}
          </p>
          <Button
            type="button"
            variant="outline"
            className={TAP}
            aria-label="Next month"
            disabled={month >= currentMonth}
            onClick={() => goTo(month + 1)}
          >
            ›
          </Button>
        </div>
      </header>
      {goals.length === 0 ? (
        <EmptyState
          title="Nothing to fill in"
          description="Once the year has goals, you can record a whole month here."
          action={
            <Link to="/plan" className="text-sm underline">
              Plan the year
            </Link>
          }
        />
      ) : (
        <form onSubmit={save} className="flex flex-col gap-3" noValidate>
          {goals.map((goal) => {
            const draft = draftOf(goal);
            return (
              <section
                key={goal.id}
                aria-label={goal.name}
                className="flex flex-col gap-2 rounded-lg border p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-semibold">{goal.name}</h2>
                  <p className="text-muted-foreground text-sm">
                    <ProgressPop
                      value={
                        goal.type === 'counter'
                          ? (goal.total ?? 0)
                          : amountInMonth(goal, month)
                      }
                    >
                      {goal.type === 'counter'
                        ? `${goal.total ?? 0} of ${targetText(goal)}`
                        : targetText(goal)}
                    </ProgressPop>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {goal.type !== 'average' && (
                    <Button
                      type="button"
                      variant="outline"
                      className={TAP}
                      aria-label={`Lower ${goal.name}`}
                      disabled={(parseValue(draft.amount, 'number') ?? 0) <= 0}
                      onClick={() => step(goal, -1)}
                    >
                      −
                    </Button>
                  )}
                  <Input
                    className={FIELD}
                    inputMode={
                      goal.type === 'average' && goal.format !== 'number'
                        ? 'text'
                        : 'decimal'
                    }
                    aria-label={`${goal.type === 'average' ? 'Value' : 'Amount'} ${goal.name}`}
                    aria-invalid={invalid.has(goal.id)}
                    placeholder={placeholderOf(goal)}
                    value={draft.amount}
                    onChange={(e) => change(goal, { amount: e.target.value })}
                  />
                  {goal.type !== 'average' && (
                    <Button
                      type="button"
                      variant="outline"
                      className={TAP}
                      aria-label={`Raise ${goal.name}`}
                      onClick={() => step(goal, 1)}
                    >
                      +
                    </Button>
                  )}
                </div>
                {invalid.has(goal.id) && (
                  <p role="alert" className="text-destructive text-sm">
                    {invalid.get(goal.id)}
                  </p>
                )}
                <Input
                  className={FIELD}
                  aria-label={`Note ${goal.name}`}
                  placeholder="Note (optional)"
                  maxLength={500}
                  value={draft.note}
                  onChange={(e) => change(goal, { note: e.target.value })}
                />
              </section>
            );
          })}
          {failed && (
            <p role="alert" className="text-destructive text-sm">
              Not saved. Your changes are still here, try again.
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={!dirty || setMonth.isPending}
          >
            Save {MONTH_NAMES[month - 1]}
          </Button>
        </form>
      )}
    </div>
  );
}

function placeholderOf(goal: YearGoal): string {
  if (goal.type !== 'average') return '0';
  if (goal.format === 'duration') return '1h 30m';
  return goal.format === 'time' ? '8:30' : '0';
}
