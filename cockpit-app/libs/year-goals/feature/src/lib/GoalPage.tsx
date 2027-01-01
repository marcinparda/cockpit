import { Link, useParams } from 'react-router-dom';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';
import {
  useYearGoals,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import {
  EmptyState,
  GoalReached,
  LazyGoalMonthsChart,
  ProgressPop,
  LINK_TAP,
  tidyNumber,
} from '@cockpit-app/year-goals-ui';
import { StepsSection } from './StepsSection';
import {
  formatAmount,
  goalColor,
  goalFormat,
  MONTH_NAMES,
  monthRows,
  progressMonth,
  targetText,
} from './goals';
import { useReachedGoal } from './useReachedGoal';
import { useSelectedYear, yearQuery } from './selectedYear';

const NONE: YearGoal[] = [];

/** A goal's history: a chart of its months, the best month and the notes. */
export function GoalPage() {
  const { id } = useParams();
  const today = new Date();
  const [year] = useSelectedYear();
  const { data, isLoading } = useYearGoals(year);
  const goals = data ?? NONE;
  const [reachedMessage, clearReached] = useReachedGoal(data, year);

  if (isLoading) return <LoadingFallback />;

  const BACK = (
    <Link
      to={`/${yearQuery(year)}`}
      className={`${LINK_TAP} text-sm underline`}
    >
      Back to the year
    </Link>
  );

  const index = goals.findIndex((g) => g.id === id);
  const goal = goals[index];
  if (!goal) {
    return (
      <main className="container mx-auto max-w-md px-4 py-6">
        <EmptyState
          title="Goal not found"
          description="This goal doesn't exist in this year."
          action={BACK}
        />
      </main>
    );
  }

  const rows = monthRows(goal, progressMonth(year, today));
  const isClock = goalFormat(goal) === 'time';
  const hasRecords = rows.some((r) => r.amount !== null);
  const unit = goal.unit ? ` ${goal.unit}` : '';
  const best = rows.find((r) => r.month === goal.best_month);
  const notes = rows.filter((r) => r.note);

  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      {reachedMessage && (
        <GoalReached
          key={reachedMessage}
          message={reachedMessage}
          onDone={clearReached}
        />
      )}
      <header className="flex flex-col gap-1">
        {BACK}
        <h1 className="text-2xl font-bold">{goal.name}</h1>
        {goal.type === 'steps' ? (
          <p className="text-muted-foreground text-sm">
            <ProgressPop value={goal.steps_done ?? 0}>
              {goal.steps_done ?? 0} of {goal.steps_total ?? 0} steps done in{' '}
              {goal.year}
              {goal.achieved ? '. Achieved.' : '.'}
            </ProgressPop>
          </p>
        ) : goal.type === 'counter' ? (
          <p className="text-muted-foreground text-sm">
            <ProgressPop value={goal.total ?? 0}>
              {tidyNumber(goal.total ?? 0)} of {tidyNumber(goal.target)}
              {unit} in {goal.year}
              {goal.achieved ? '. Achieved.' : '.'}
            </ProgressPop>
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Target {targetText(goal)}. {goal.successful_months ?? 0} of{' '}
            {goal.months_total ?? 12} months succeeded in {goal.year}.
          </p>
        )}
        {goal.starting_amount > 0 && (
          <p className="text-muted-foreground text-sm">
            Starting amount: {tidyNumber(goal.starting_amount)}
            {unit}, not part of any month.
          </p>
        )}
      </header>
      {goal.type === 'steps' ? (
        <StepsSection goal={goal} lastMonth={progressMonth(year, today)} />
      ) : !hasRecords ? (
        <EmptyState
          title="No months recorded yet"
          description="Add progress with +1 or fill in a month, and its history shows here."
          action={
            <Link
              to={`/month${yearQuery(year)}`}
              className={`${LINK_TAP} text-sm underline`}
            >
              Fill in a month
            </Link>
          }
        />
      ) : (
        <>
          <p className="font-medium">
            {best
              ? `Best month: ${MONTH_NAMES[best.month - 1]} with ${formatAmount(goal, best.amount ?? 0)}`
              : 'No best month yet'}
          </p>
          <div role="img" aria-label={`Chart of ${goal.name} by month`}>
            <LazyGoalMonthsChart
              points={rows.map((r) => ({
                label: MONTH_NAMES[r.month - 1].slice(0, 3),
                amount: r.amount,
              }))}
              bestIndex={rows.findIndex((r) => r.month === goal.best_month)}
              color={goalColor(index)}
              fit={goal.type === 'average'}
              clockTarget={isClock ? goal.target : undefined}
              format={(value) => formatAmount(goal, value)}
            />
          </div>
          {isClock && (
            <p className="text-muted-foreground text-center text-xs">
              The line is the target, {formatAmount(goal, goal.target)}. Later
              times go up, earlier ones down.
            </p>
          )}
          <table className="w-full text-sm">
            <caption className="sr-only">{goal.name} by month</caption>
            <thead>
              <tr className="text-muted-foreground text-left">
                <th className="py-1 font-medium">Month</th>
                <th className="py-1 font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.month} className="border-t">
                  <td className="py-1">{MONTH_NAMES[r.month - 1]}</td>
                  <td className="py-1">
                    {r.amount === null
                      ? 'No record'
                      : formatAmount(goal, r.amount)}
                    {r.month === goal.best_month && ' (best)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {notes.length > 0 && (
            <section aria-label="Notes" className="flex flex-col gap-1">
              <h2 className="font-semibold">Notes</h2>
              <ul className="flex flex-col gap-1 text-sm">
                {notes.map((r) => (
                  <li key={r.month}>
                    <span className="font-medium">
                      {MONTH_NAMES[r.month - 1]}:
                    </span>{' '}
                    {r.note}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
