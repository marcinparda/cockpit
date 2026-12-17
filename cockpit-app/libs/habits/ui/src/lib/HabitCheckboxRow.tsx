import { useId } from 'react';
import { Badge } from '@cockpit-app/shared-react-ui';
import { cn } from '@cockpit-app/shared-utils';
import { CheckboxInput } from './Checkbox';
import { DEFAULT_SWATCH_COLOR } from './colors';
import { HABIT_ICONS } from './icons';
import { truncateName } from './utils/text';

/** Fields the row reads; any richer habit object satisfies it. */
export interface CheckableHabit {
  name: string;
  icon: string;
  color?: string | null;
  is_archived: boolean;
}

interface HabitCheckboxRowProps {
  habit: CheckableHabit;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

/**
 * A Habit to pick in a list: its icon on its colour, its name and a checkbox. The whole row is
 * the click target, and the checkbox is named by the Habit's name alone.
 */
export function HabitCheckboxRow({
  habit,
  checked,
  onCheckedChange,
}: HabitCheckboxRowProps) {
  const nameId = useId();
  const archivedId = useId();
  const Icon = HABIT_ICONS[habit.icon] ?? HABIT_ICONS['Star'];

  return (
    <label
      className={cn(
        'bg-card text-card-foreground flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition-colors select-none',
        'hover:bg-accent/50 has-[:checked]:border-primary has-[:checked]:bg-primary/5',
        'has-[:focus-visible]:ring-ring/50 has-[:focus-visible]:ring-[3px]',
      )}
    >
      <span
        data-testid="habit-icon"
        aria-hidden="true"
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          habit.is_archived && 'opacity-60',
        )}
        style={{ backgroundColor: habit.color ?? DEFAULT_SWATCH_COLOR }}
      >
        <Icon size={18} className="text-white" />
      </span>
      <span
        id={nameId}
        className="min-w-0 flex-1 truncate font-medium"
        title={habit.name}
      >
        {truncateName(habit.name)}
      </span>
      {habit.is_archived && (
        <Badge id={archivedId} variant="secondary">
          Archived
        </Badge>
      )}
      <CheckboxInput
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-labelledby={nameId}
        aria-describedby={habit.is_archived ? archivedId : undefined}
      />
    </label>
  );
}
