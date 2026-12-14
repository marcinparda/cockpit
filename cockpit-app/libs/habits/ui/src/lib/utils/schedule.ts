/** The daily / weekly / monthly shortcuts of a Schedule ("once every N days"). */
export const SCHEDULE_SHORTCUTS = [
  { label: 'Daily', days: 1 },
  { label: 'Weekly', days: 7 },
  { label: 'Monthly', days: 30 },
] as const;

/** A Schedule as text: Daily, Weekly, Monthly or "Every N days". */
export function scheduleLabel(intervalDays: number): string {
  const shortcut = SCHEDULE_SHORTCUTS.find((s) => s.days === intervalDays);
  return shortcut ? shortcut.label : `Every ${intervalDays} days`;
}
