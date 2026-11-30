/** Fields that decide whether a habit has a detail page yet. */
export interface LinkableHabit {
  id: string;
  /** Set while the server has not confirmed the habit (a Pending item). */
  _pending?: true;
}

/**
 * Opens the habit's detail page, unless the habit is pending: the server
 * does not know its id yet, so the page would have nothing to load.
 */
export function openHabitDetail(
  habit: LinkableHabit,
  navigate: (path: string) => unknown,
): void {
  if (habit._pending) return;
  void navigate(`/habits/${habit.id}`);
}
