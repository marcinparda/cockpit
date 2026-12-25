import { useState, type FormEvent } from 'react';
import { Button, Input, Label } from '@cockpit-app/shared-react-ui';
import {
  useCreateGoalCategory,
  useGoalCategories,
  useYearGoalMutations,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { validateGoalForm, type GoalFormErrors } from './goals';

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

/** Adds a yearly counter, or edits one. */
export function GoalForm({ year, goal, onDone }: GoalFormProps) {
  const { data: categories = [] } = useGoalCategories();
  const createCategory = useCreateGoalCategory();
  const { createGoal, updateGoal } = useYearGoalMutations();

  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [unit, setUnit] = useState(goal?.unit ?? '');
  const [startingAmount, setStartingAmount] = useState(
    goal && goal.starting_amount > 0 ? String(goal.starting_amount) : '',
  );
  const [categoryId, setCategoryId] = useState(
    goal?.category_id ?? NO_CATEGORY,
  );
  const [newCategory, setNewCategory] = useState('');
  const [errors, setErrors] = useState<GoalFormErrors>({});
  const [failed, setFailed] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateGoalForm({ name, target, unit, startingAmount });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setFailed(false);
    try {
      let category: string | null = categoryId || null;
      if (categoryId === NEW_CATEGORY) {
        const typed = newCategory.trim();
        category = typed ? (await createCategory.mutateAsync(typed)).id : null;
      }
      const payload = {
        name: name.trim(),
        target: Number(target),
        unit: unit.trim() || null,
        category_id: category,
        starting_amount: startingAmount.trim() ? Number(startingAmount) : 0,
      };
      if (goal) await updateGoal.mutateAsync({ id: goal.id, ...payload });
      else await createGoal.mutateAsync({ year, ...payload });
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
      <div className="grid grid-cols-2 gap-3">
        <Field id="goal-target" label="Target" error={errors.target}>
          <Input
            id="goal-target"
            type="number"
            inputMode="decimal"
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
