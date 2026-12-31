import { useState, type FormEvent } from 'react';
import { Button, Input, Label, Textarea } from '@cockpit-app/shared-react-ui';
import {
  useCreateGoalCategory,
  useGoalCategories,
  useYearGoalMutations,
  type GoalDirection,
  type GoalFormat,
  type GoalType,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { tidyNumber } from '@cockpit-app/year-goals-ui';
import {
  formatValue,
  stepNames,
  parseValue,
  validateGoalForm,
  type GoalFormErrors,
} from './goals';
import { hasMonths, hasStartingAmount, hasTarget } from './goalTypes';

const NO_CATEGORY = '';
const NEW_CATEGORY = '__new__';

const SELECT_CLASS =
  'border-input bg-background focus-visible:ring-ring h-11 w-full rounded-md border px-3 text-base focus-visible:ring-2 focus-visible:outline-none';

interface GoalFormProps {
  year: number;
  /** The goal being edited; a new goal when missing. */
  goal?: YearGoal;
  onDone: () => void;
}

/** Adds a yearly counter, a monthly goal or an average, or edits one. */
export function GoalForm({ year, goal, onDone }: GoalFormProps) {
  const { data: categories = [] } = useGoalCategories();
  const createCategory = useCreateGoalCategory();
  const { createGoal, updateGoal } = useYearGoalMutations();

  const [name, setName] = useState(goal?.name ?? '');
  const [type, setType] = useState<GoalType>(goal?.type ?? 'counter');
  const [direction, setDirection] = useState<GoalDirection>(
    goal?.direction ?? 'at_most',
  );
  const [format, setFormat] = useState<GoalFormat>(goal?.format ?? 'number');
  const [target, setTarget] = useState(
    goal ? formatValue(goal.target, goal.format ?? 'number') : '',
  );
  const [steps, setSteps] = useState('');
  const [unit, setUnit] = useState(goal?.unit ?? '');
  const [startingAmount, setStartingAmount] = useState(
    goal && goal.starting_amount > 0
      ? String(tidyNumber(goal.starting_amount))
      : '',
  );
  const [categoryId, setCategoryId] = useState(
    goal?.category_id ?? NO_CATEGORY,
  );
  const [newCategory, setNewCategory] = useState('');
  const [errors, setErrors] = useState<GoalFormErrors>({});
  const [failed, setFailed] = useState(false);
  /** A goal with results keeps its type and format. */
  const locked = !!goal && (goal.months.length > 0 || !hasMonths(goal.type));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateGoalForm({
      name,
      target,
      unit,
      startingAmount,
      type,
      format,
      // Steps of an existing goal are edited on its page.
      steps: goal ? undefined : steps,
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setFailed(false);
    try {
      let category: string | null = categoryId || null;
      if (categoryId === NEW_CATEGORY) {
        const typed = newCategory.trim();
        if (!typed) category = null;
        else {
          const existing = categories.find(
            (c) => c.name.trim().toLowerCase() === typed.toLowerCase(),
          );
          category = (existing ?? (await createCategory.mutateAsync(typed))).id;
          // A retry after a failed goal save uses this category, not a new one.
          setCategoryId(category);
        }
      }
      const isSteps = !hasTarget(type);
      const payload = {
        name: name.trim(),
        type,
        ...(!isSteps && {
          target:
            type === 'average'
              ? (parseValue(target, format) as number)
              : Number(target),
        }),
        direction: type === 'average' ? direction : null,
        format: type === 'average' ? format : null,
        unit: isSteps ? null : unit.trim() || null,
        category_id: category,
        starting_amount:
          hasStartingAmount(type) && startingAmount.trim()
            ? Number(startingAmount)
            : 0,
      };
      if (goal) await updateGoal.mutateAsync({ id: goal.id, ...payload });
      else {
        await createGoal.mutateAsync({
          year,
          ...payload,
          ...(isSteps && { steps: stepNames(steps) }),
        });
      }
      onDone();
    } catch {
      setFailed(true);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => void handleSubmit(e)}
      aria-label={goal ? `Edit ${goal.name}` : 'Add a goal'}
      className="flex flex-col gap-3"
    >
      <Field id="goal-name" label="Name" error={errors.name}>
        <Input
          id="goal-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={!!errors.name}
          placeholder="30 films"
        />
      </Field>
      <Field id="goal-type" label="Type">
        <select
          id="goal-type"
          className={SELECT_CLASS}
          value={type}
          disabled={locked}
          onChange={(e) => setType(e.target.value as GoalType)}
        >
          <option value="counter">Yearly counter</option>
          <option value="monthly">Monthly goal</option>
          <option value="average">Average</option>
          <option value="steps" disabled={!!goal && goal.type !== 'steps'}>
            Steps
          </option>
        </select>
        {locked && (
          <p className="text-muted-foreground text-sm">
            The type can't change once the goal has results or steps.
          </p>
        )}
      </Field>
      {type === 'average' && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="goal-direction" label="Direction">
            <select
              id="goal-direction"
              className={SELECT_CLASS}
              value={direction}
              onChange={(e) => setDirection(e.target.value as GoalDirection)}
            >
              <option value="at_least">At least</option>
              <option value="at_most">At most</option>
            </select>
          </Field>
          <Field id="goal-format" label="Format">
            <select
              id="goal-format"
              className={SELECT_CLASS}
              value={format}
              disabled={locked}
              onChange={(e) => setFormat(e.target.value as GoalFormat)}
            >
              <option value="number">Number</option>
              <option value="duration">Duration</option>
              <option value="time">Time of day</option>
            </select>
          </Field>
        </div>
      )}
      {type === 'steps' && !goal && (
        <Field
          id="goal-steps"
          label="Steps (one per line)"
          error={errors.steps}
        >
          <Textarea
            id="goal-steps"
            rows={4}
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
            aria-invalid={!!errors.steps}
            placeholder={'Book a trip\nPack'}
          />
        </Field>
      )}
      {hasTarget(type) && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="goal-target" label="Target" error={errors.target}>
            <Input
              id="goal-target"
              type={
                type === 'average' && format !== 'number' ? 'text' : 'number'
              }
              inputMode={
                type === 'average' && format !== 'number' ? 'text' : 'decimal'
              }
              placeholder={
                type === 'average' && format === 'duration'
                  ? '1h 30m'
                  : type === 'average' && format === 'time'
                    ? '8:30'
                    : undefined
              }
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-invalid={!!errors.target}
            />
          </Field>
          <Field id="goal-unit" label="Unit (optional)">
            <Input
              id="goal-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="films"
            />
          </Field>
        </div>
      )}
      {hasStartingAmount(type) && (
        <Field
          id="goal-starting"
          label="Starting amount (optional)"
          error={errors.startingAmount}
        >
          <Input
            id="goal-starting"
            type="number"
            inputMode="decimal"
            value={startingAmount}
            onChange={(e) => setStartingAmount(e.target.value)}
            aria-invalid={!!errors.startingAmount}
          />
        </Field>
      )}
      <Field id="goal-category" label="Category">
        <select
          id="goal-category"
          className={SELECT_CLASS}
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value={NO_CATEGORY}>No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={NEW_CATEGORY}>New category…</option>
        </select>
      </Field>
      {categoryId === NEW_CATEGORY && (
        <Field id="goal-new-category" label="New category name">
          <Input
            id="goal-new-category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
        </Field>
      )}
      {failed && (
        <p role="alert" className="text-destructive text-sm">
          The goal could not be saved. Try again.
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="lg" className="flex-1">
          {goal ? 'Save changes' : 'Add goal'}
        </Button>
        {goal && (
          <Button type="button" size="lg" variant="outline" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}

function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
