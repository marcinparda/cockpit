/** A Schedule ("once every N days") as text: Daily, Weekly, Monthly or "Every N days". */
export function scheduleLabel(intervalDays: number): string {
  if (intervalDays === 1) return 'Daily';
  if (intervalDays === 7) return 'Weekly';
  if (intervalDays === 30) return 'Monthly';
  return `Every ${intervalDays} days`;
}
