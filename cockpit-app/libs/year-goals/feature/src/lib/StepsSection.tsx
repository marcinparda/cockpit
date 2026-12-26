import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { Button, Input } from '@cockpit-app/shared-react-ui';
import {
  useYearGoalMutations,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { MONTH_NAMES } from './goals';

const SELECT_CLASS =
  'border-input bg-background focus-visible:ring-ring h-11 rounded-md border px-2 text-base focus-visible:ring-2 focus-visible:outline-none';

interface StepsSectionProps {
  goal: YearGoal;
  /** The last month a step can be done in. */
  lastMonth: number;
}

/**
 * The steps of a goal made of steps: tick off (the month is remembered and can
 * be corrected), rename, reorder, remove and add, at any time of the year.
 */
export function StepsSection({ goal, lastMonth }: StepsSectionProps) {
  const { addStep, changeStep, removeStep, reorderSteps } =
    useYearGoalMutations();
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(
    null,
  );
  const steps = goal.steps ?? [];

  function move(index: number, by: -1 | 1) {
    const ids = steps.map((s) => s.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    reorderSteps.mutate({ id: goal.id, stepIds: ids });
  }

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    addStep.mutate({ id: goal.id, name }, { onSuccess: () => setNewName('') });
  }

  function handleRename(event: FormEvent) {
    event.preventDefault();
    const name = renaming?.name.trim();
    if (!renaming || !name) return;
    changeStep.mutate(
      { id: goal.id, stepId: renaming.id, name },
      { onSuccess: () => setRenaming(null) },
    );
  }

  return (
    <section aria-label="Steps" className="flex flex-col gap-3">
      <h2 className="font-semibold">Steps</h2>
      <ul className="flex flex-col divide-y">
        {steps.map((step, index) => {
          const done = step.done_month != null;
          return (
            <li key={step.id} className="flex flex-col gap-2 py-2">
              {renaming?.id === step.id ? (
                <form className="flex gap-2" onSubmit={handleRename}>
                  <Input
                    aria-label={`Name of ${step.name}`}
                    value={renaming.name}
                    onChange={(e) =>
                      setRenaming({ id: step.id, name: e.target.value })
                    }
                  />
                  <Button type="submit">Save</Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setRenaming(null)}
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-6"
                    checked={done}
                    aria-label={`Done: ${step.name}`}
                    onChange={() =>
                      changeStep.mutate({
                        id: goal.id,
                        stepId: step.id,
                        done: !done,
                      })
                    }
                  />
                  <span className={done ? 'flex-1 line-through' : 'flex-1'}>
                    {step.name}
                  </span>
                  {done && (
                    <select
                      className={SELECT_CLASS}
                      aria-label={`Month of ${step.name}`}
                      value={step.done_month ?? ''}
                      onChange={(e) =>
                        changeStep.mutate({
                          id: goal.id,
                          stepId: step.id,
                          done_month: Number(e.target.value),
                        })
                      }
                    >
                      {MONTH_NAMES.slice(0, lastMonth).map((name, i) => (
                        <option key={name} value={i + 1}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setRenaming({ id: step.id, name: step.name })
                    }
                    aria-label={`Rename ${step.name}`}
                  >
                    Rename
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={index === 0}
                    aria-label={`Move ${step.name} up`}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={index === steps.length - 1}
                    aria-label={`Move ${step.name} down`}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={steps.length === 1}
                    aria-label={`Remove ${step.name}`}
                    onClick={() =>
                      removeStep.mutate({ id: goal.id, stepId: step.id })
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              )}
              {done && renaming?.id !== step.id && (
                <p className="text-muted-foreground pl-8 text-sm">
                  Done in {MONTH_NAMES[(step.done_month ?? 1) - 1]}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <form className="flex gap-2" onSubmit={handleAdd}>
        <Input
          aria-label="New step"
          placeholder="Add a step"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <Button type="submit">Add step</Button>
      </form>
    </section>
  );
}
