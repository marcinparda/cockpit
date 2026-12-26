import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from '@cockpit-app/shared-react-ui';
import {
  useYearGoalMutations,
  useYearGoals,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { EmptyState } from '@cockpit-app/year-goals-ui';
import { GoalForm } from './GoalForm';

export function PlanPage() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [editing, setEditing] = useState<YearGoal | null>(null);
  const [deleting, setDeleting] = useState<YearGoal | null>(null);
  const [added, setAdded] = useState(0);
  const { data: goals = [] } = useYearGoals(year);
  const { deleteGoal } = useYearGoalMutations();

  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">Plan the year</h1>
      <div role="group" aria-label="Year" className="flex gap-2">
        {[thisYear, thisYear + 1].map((y) => (
          <Button
            key={y}
            type="button"
            variant={y === year ? 'default' : 'outline'}
            aria-pressed={y === year}
            onClick={() => {
              setYear(y);
              setEditing(null);
            }}
          >
            {y}
          </Button>
        ))}
      </div>

      <section aria-label="Goals of the year" className="flex flex-col gap-2">
        <h2 className="text-muted-foreground text-sm font-semibold">
          Goals of {year}
        </h2>
        {goals.length === 0 ? (
          <EmptyState
            title="No goals planned"
            description="Goals you write down for the year will be listed here."
          />
        ) : (
          <ul className="divide-y">
            {goals.map((goal) =>
              editing?.id === goal.id ? (
                <li key={goal.id} className="py-3">
                  <GoalForm
                    year={year}
                    goal={goal}
                    onDone={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li
                  key={goal.id}
                  className="flex items-center justify-between gap-2 py-3"
                >
                  <span>
                    <span className="font-medium">{goal.name}</span>
                    <span className="text-muted-foreground block text-sm">
                      {goal.target}
                      {goal.unit ? ` ${goal.unit}` : ''}
                      {goal.category_name ? ` · ${goal.category_name}` : ''}
                    </span>
                  </span>
                  <span className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${goal.name}`}
                      onClick={() => setEditing(goal)}
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${goal.name}`}
                      onClick={() => setDeleting(goal)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </span>
                </li>
              ),
            )}
          </ul>
        )}
      </section>

      <section aria-label="Add a goal" className="flex flex-col gap-2">
        <h2 className="text-muted-foreground text-sm font-semibold">
          Add a goal
        </h2>
        <GoalForm
          key={`${year}-${added}`}
          year={year}
          onDone={() => setAdded((n) => n + 1)}
        />
      </section>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The goal and its progress are removed. This can not be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleting && deleteGoal.mutate(deleting.id)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
