import { Link } from 'react-router-dom';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';
import {
  useYearGoalMutations,
  useYearGoals,
} from '@cockpit-app/year-goals-data-access';
import { EmptyState, GoalCard } from '@cockpit-app/year-goals-ui';
import {
  amountInMonth,
  goalColor,
  groupByCategory,
  progressMonth,
} from './goals';

export function YearPage() {
  const today = new Date();
  const year = today.getFullYear();
  const { data: goals = [], isLoading } = useYearGoals(year);
  const { changeProgress } = useYearGoalMutations();

  if (isLoading) return <LoadingFallback />;

  const month = progressMonth(year, today);
  const reached = goals.filter((g) => g.achieved).length;
  const colors = new Map(goals.map((g, i) => [g.id, goalColor(i)]));

  return (
    <div className="container mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <header>
        <h1 className="text-2xl font-bold">Year</h1>
        {goals.length > 0 && (
          <p className="text-muted-foreground text-sm">
            {year}. {reached} of {goals.length} goals reached.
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
        groupByCategory(goals).map(({ category, goals: group }) => (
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
              {group.map((goal) => (
                <GoalCard
                  key={goal.id}
                  name={goal.name}
                  total={goal.total}
                  target={goal.target}
                  unit={goal.unit}
                  achieved={goal.achieved}
                  color={colors.get(goal.id) ?? goalColor(0)}
                  detailTo={`/goal/${goal.id}`}
                  canUndo={amountInMonth(goal, month) > 0}
                  onPlusOne={() =>
                    changeProgress.mutate({ id: goal.id, delta: 1 })
                  }
                  onUndo={() =>
                    changeProgress.mutate({ id: goal.id, delta: -1 })
                  }
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
