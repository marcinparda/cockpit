import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, LoadingFallback } from '@cockpit-app/shared-react-ui';
import {
  useYearGoals,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { EmptyState, GoalReached } from '@cockpit-app/year-goals-ui';
import { MONTH_NAMES, progressMonth } from './goals';
import { hasMonths } from './goalTypes';
import { MonthGoalRow } from './MonthGoalRow';
import { useMonthDrafts } from './useMonthDrafts';
import { useReachedGoal } from './useReachedGoal';
import { useSelectedYear, YearSwitcher, yearQuery } from './selectedYear';

/** Phone tap targets: 44px below `md`, the usual size from `md` up. */
const TAP = 'size-11 md:size-9';
const NONE: YearGoal[] = [];

export function MonthPage() {
  const today = new Date();
  const [year, selectYear] = useSelectedYear();
  const currentMonth = progressMonth(year, today);
  const { data, isLoading } = useYearGoals(year);
  const allGoals = data ?? NONE;
  const [reachedMessage, clearReached] = useReachedGoal(data, year);
  // Steps are ticked off on the goal's own page, not filled in per month.
  const goals = allGoals.filter((g) => hasMonths(g.type) && !g.dropped);

  const [month, setMonthNumber] = useState(currentMonth);
  const { draftOf, change, step, reset, save, failed, invalid, dirty, saving } =
    useMonthDrafts(goals, month);

  if (isLoading) return <LoadingFallback />;

  const goTo = (target: number) => {
    setMonthNumber(target);
    reset();
  };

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
            reset();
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
          {goals.map((goal) => (
            <MonthGoalRow
              key={goal.id}
              goal={goal}
              month={month}
              draft={draftOf(goal)}
              problem={invalid.get(goal.id)}
              onChange={(patch) => change(goal, patch)}
              onStep={(by) => step(goal, by)}
            />
          ))}
          {failed && (
            <p role="alert" className="text-destructive text-sm">
              Not saved. Your changes are still here, try again.
            </p>
          )}
          <Button type="submit" size="lg" disabled={!dirty || saving}>
            Save {MONTH_NAMES[month - 1]}
          </Button>
        </form>
      )}
    </div>
  );
}
