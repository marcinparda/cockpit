import type { Habit, HabitEntry } from '@cockpit-app/habits-data-access';

export type EntryStatus = 'done' | 'notDone' | 'unlogged';

type EntryValues = Partial<
  Pick<HabitEntry, 'boolean_value' | 'numeric_value' | 'text_value'>
>;

/**
 * Whether a Habit counts as done on a day, from its Entry. `boolean_value:
 * false` means not done on every type; a numeric Habit is done at or over its
 * target, or with any value when it has none.
 */
export function entryStatus(
  habit: Pick<Habit, 'type' | 'target_value'>,
  entry: EntryValues | undefined,
): EntryStatus {
  if (!entry) return 'unlogged';
  if (entry.boolean_value === false) return 'notDone';
  return isDone(habit, entry) ? 'done' : 'unlogged';
}

function isDone(
  habit: Pick<Habit, 'type' | 'target_value'>,
  entry: EntryValues,
): boolean {
  switch (habit.type) {
    case 'boolean':
      return entry.boolean_value === true;
    case 'numeric':
      if (entry.numeric_value == null) return false;
      return (
        habit.target_value == null || entry.numeric_value >= habit.target_value
      );
    case 'text':
      return !!entry.text_value?.trim();
  }
}
