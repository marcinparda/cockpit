import type { YearGoal } from '@cockpit-app/year-goals-data-access';

/** Ring colours, one per goal in turn. */
const COLORS = [
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#10b981',
  '#ef4444',
];

export function goalColor(index: number): string {
  return COLORS[index % COLORS.length];
}

export interface GoalGroup {
  /** The category's name; null for goals without one. */
  category: string | null;
  goals: YearGoal[];
}

/** Goals grouped by category in order of first appearance; goals without a category come last. */
export function groupByCategory(goals: YearGoal[]): GoalGroup[] {
  const groups = new Map<string | null, YearGoal[]>();
  for (const goal of goals) {
    const key = goal.category_name ?? null;
    groups.set(key, [...(groups.get(key) ?? []), goal]);
  }
  const named = [...groups].filter(([category]) => category !== null);
  const rest = groups.get(null);
  return [
    ...named.map(([category, list]) => ({ category, goals: list })),
    ...(rest ? [{ category: null, goals: rest }] : []),
  ];
}

/**
 * The month +1 changes, as the API works it out: the current month in the
 * current year, December in a past year, January in a later one.
 */
export function progressMonth(year: number, today: Date): number {
  const currentYear = today.getFullYear();
  if (year === currentYear) return today.getMonth() + 1;
  return year < currentYear ? 12 : 1;
}

export function amountInMonth(goal: YearGoal, month: number): number {
  return goal.months.find((m) => m.month === month)?.amount ?? 0;
}

export interface GoalFormValues {
  name: string;
  target: string;
  unit: string;
  startingAmount: string;
}

export type GoalFormErrors = Partial<Record<keyof GoalFormValues, string>>;

/** What is missing or wrong in a goal form; empty when it can be saved. */
export function validateGoalForm(values: GoalFormValues): GoalFormErrors {
  const errors: GoalFormErrors = {};
  if (!values.name.trim()) errors.name = 'Name is required';
  if (values.target.trim() === '') {
    errors.target = 'Target is required';
  } else if (!(Number(values.target) > 0)) {
    errors.target = 'Target must be more than 0';
  }
  if (
    values.startingAmount.trim() !== '' &&
    !(Number(values.startingAmount) >= 0)
  ) {
    errors.startingAmount = 'Starting amount can not be below 0';
  }
  return errors;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function noteInMonth(goal: YearGoal, month: number): string {
  return goal.months.find((m) => m.month === month)?.note ?? '';
}

/** A month's amount as an amount field holds it: empty when nothing is recorded. */
export function amountTextInMonth(goal: YearGoal, month: number): string {
  const amount = amountInMonth(goal, month);
  return amount > 0 ? String(amount) : '';
}

/** What an amount field holds: empty is cleared (null), a number below 0 or not a number is invalid (undefined). */
export function parseAmount(text: string): number | null | undefined {
  if (text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

export interface MonthRow {
  month: number;
  /** Null: no record for the month, which is not the same as 0. */
  amount: number | null;
  note: string | null;
}

/** Every month from January to `lastMonth`, with what was recorded in it. */
export function monthRows(goal: YearGoal, lastMonth: number): MonthRow[] {
  return Array.from({ length: lastMonth }, (_, i) => {
    const record = goal.months.find((m) => m.month === i + 1);
    return {
      month: i + 1,
      amount: record?.amount ?? null,
      note: record?.note ?? null,
    };
  });
}
