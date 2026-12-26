import { Link } from 'react-router-dom';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';
import {
  useYearGoalMutations,
  useYearGoals,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import {
  EmptyState,
  GoalCard,
  GoalReached,
  LINK_TAP,
  PeriodicGoalCard,
  StepsGoalCard,
} from '@cockpit-app/year-goals-ui';
import {
  amountInMonth,
  formatAmount,
  goalColor,
  groupByCategory,
  progressMonth,
  targetText,
} from './goals';
import { useReachedGoal } from './useReachedGoal';
import { useSelectedYear, YearSwitcher, yearQuery } from './selectedYear';

const NONE: YearGoal[] = [];

export function YearPage() {
  const today = new Date();
  const [year, selectYear] = useSelectedYear();
  const { data, isLoading } = useYearGoals(year);
  const goals = data ?? NONE;
  const [reachedMessage, clearReached] = useReachedGoal(data, year);
  const { changeProgress, changeStep, takeBackGoal } = useYearGoalMutations();

  if (isLoading) return <LoadingFallback />;

  const month = progressMonth(year, today);
  // A year that hasn't begun takes no progress yet.
  const begun = year <= today.getFullYear();
  // Monthly goals and averages are never reached as a whole: they count months.
  const active = goals.filter((g) => !g.dropped);
  const dropped = goals.filter((g) => g.dropped);
  const counters = active.filter(
    (g) => g.type === 'counter' || g.type === 'steps',
  );
  const reached = counters.filter((g) => g.achieved).length;
  const colors = new Map(active.map((g, i) => [g.id, goalColor(i)]));

  return (
    <div className="container mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      {reachedMessage && (
        <GoalReached
          key={reachedMessage}
          message={reachedMessage}
          onDone={clearReached}
        />
      )}
      <header>
        <h1 className="text-2xl font-bold">Year</h1>
        <YearSwitcher year={year} onChange={selectYear} />
        {goals.length > 0 && (
          <p className="text-muted-foreground text-sm">
            {year}.{' '}
            {counters.length > 0 &&
              `${reached} of ${counters.length} goals reached.`}
          </p>
        )}
      </header>
      {goals.length === 0 ? (
        <EmptyState
          title="No goals yet"
          description="The goals of the year will show here as cards with their progress."
          action={
            <Link to="/plan" className="text-sm underline">
              Plan the year
            </Link>
          }
        />
      ) : (
        groupByCategory(active).map(({ category, goals: group }) => (
          <section
            key={category ?? ''}
            aria-label={category ?? 'Other goals'}
            className="flex flex-col gap-2"
          >
            {category && (
              <h2 className="text-muted-foreground text-sm font-semibold">
                {category}
              </h2>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {group.map((goal) =>
                goal.type === 'steps' ? (
                  <StepsGoalCard
                    key={goal.id}
                    name={goal.name}
                    done={goal.steps_done ?? 0}
                    total={goal.steps_total ?? 0}
                    achieved={goal.achieved}
                    color={colors.get(goal.id) ?? goalColor(0)}
                    detailTo={`/goal/${goal.id}${yearQuery(year)}`}
                    noProgress={goal.no_progress}
                    notAchieved={goal.not_achieved}
                    {...(goal.steps?.length === 1 && {
                      onToggle: () =>
                        changeStep.mutate({
                          id: goal.id,
                          stepId: goal.steps?.[0].id as string,
                          done: !goal.achieved,
                        }),
                    })}
                  />
                ) : goal.type === 'counter' ? (
                  <GoalCard
                    key={goal.id}
                    name={goal.name}
                    total={goal.total ?? 0}
                    target={goal.target}
                    unit={goal.unit}
                    achieved={goal.achieved}
                    color={colors.get(goal.id) ?? goalColor(0)}
                    detailTo={`/goal/${goal.id}${yearQuery(year)}`}
                    noProgress={goal.no_progress}
                    notAchieved={goal.not_achieved}
                    pace={
                      goal.pace
                        ? {
                            difference: goal.pace.difference,
                            neededPerMonth: goal.pace.needed_per_month,
                          }
                        : null
                    }
                    {...(begun && {
                      canUndo: amountInMonth(goal, month) > 0,
                      onPlusOne: () =>
                        changeProgress.mutate({ id: goal.id, delta: 1 }),
                      onUndo: () =>
                        changeProgress.mutate({ id: goal.id, delta: -1 }),
                    })}
                  />
                ) : (
                  <PeriodicGoalCard
                    key={goal.id}
                    name={goal.name}
                    value={
                      goal.current_value == null
                        ? null
                        : formatAmount(goal, goal.current_value)
                    }
                    target={targetText(goal)}
                    progress={amountInMonth(goal, month)}
                    successful={goal.successful_months ?? 0}
                    monthsTotal={goal.months_total ?? 12}
                    color={colors.get(goal.id) ?? goalColor(0)}
                    detailTo={`/goal/${goal.id}${yearQuery(year)}`}
                    noProgress={goal.no_progress}
                    {...(begun &&
                      goal.type === 'monthly' && {
                        canUndo: amountInMonth(goal, month) > 0,
                        onPlusOne: () =>
                          changeProgress.mutate({ id: goal.id, delta: 1 }),
                        onUndo: () =>
                          changeProgress.mutate({ id: goal.id, delta: -1 }),
                      })}
                  />
                ),
              )}
            </div>
          </section>
        ))
      )}
      {dropped.length > 0 && (
        <section aria-label="Dropped goals" className="flex flex-col gap-2">
          <h2 className="text-muted-foreground text-sm font-semibold">
            Dropped goals
          </h2>
          <ul className="divide-y">
            {dropped.map((goal) => (
              <li
                key={goal.id}
                className="flex items-center justify-between gap-2 py-3"
              >
                <span>
                  <Link
                    to={`/goal/${goal.id}${yearQuery(year)}`}
                    className={`${LINK_TAP} font-medium hover:underline`}
                  >
                    {goal.name}
                  </Link>
                  {goal.drop_reason && (
                    <span className="text-muted-foreground block text-sm">
                      {goal.drop_reason}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  aria-label={`Take back ${goal.name}`}
                  onClick={() => takeBackGoal.mutate(goal.id)}
                  className="bg-background hover:bg-accent focus-visible:ring-ring h-11 rounded-lg border px-3 font-medium focus-visible:ring-2 focus-visible:outline-none"
                >
                  Take back
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
