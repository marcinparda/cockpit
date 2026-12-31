import type { GoalFormat, YearGoal } from '@cockpit-app/year-goals-data-access';
import { tidyNumber } from '@cockpit-app/year-goals-ui';
import { hasTarget } from './goalTypes';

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
  type?: YearGoal['type'];
  format?: GoalFormat;
  /** The steps of a new goal made of steps, one per line. */
  steps?: string;
}

/** The step names typed one per line, without the blank lines. */
export function stepNames(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export type GoalFormErrors = Partial<Record<keyof GoalFormValues, string>>;

/** What is missing or wrong in a goal form; empty when it can be saved. */
export function validateGoalForm(values: GoalFormValues): GoalFormErrors {
  const errors: GoalFormErrors = {};
  if (!values.name.trim()) errors.name = 'Name is required';
  if (values.type && !hasTarget(values.type)) {
    if (values.steps !== undefined && stepNames(values.steps).length === 0) {
      errors.steps = 'Add at least one step';
    }
    return errors;
  }
  const format = values.type === 'average' ? (values.format ?? 'number') : null;
  if (values.target.trim() === '') {
    errors.target = 'Target is required';
  } else if (format && format !== 'number') {
    const value = parseValue(values.target, format);
    if (typeof value !== 'number') {
      errors.target = formatExpectation(format);
    } else if (format === 'duration' && value <= 0) {
      errors.target = 'Target must be more than 0';
    }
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
  if (goal.type === 'average') {
    const record = goal.months.find((m) => m.month === month);
    return record ? formatValue(record.amount, goalFormat(goal)) : '';
  }
  const amount = amountInMonth(goal, month);
  return amount > 0 ? String(tidyNumber(amount)) : '';
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The format a goal's amounts are typed in: an average's own, a plain number otherwise. */
export function goalFormat(goal: YearGoal): GoalFormat {
  return goal.type === 'average' ? (goal.format ?? 'number') : 'number';
}

/** A value as a User types and reads it: "1h 30m", "50m", "8:30" or a plain number. */
export function formatValue(value: number, format: GoalFormat): string {
  if (format === 'time') {
    const minutes = Math.round(value);
    return `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`;
  }
  if (format === 'duration') {
    const minutes = Math.round(value);
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest}m`;
    return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
  }
  return String(tidyNumber(value));
}

/** What is expected in a field of a format, shown when the text doesn't fit. */
function formatExpectation(format: GoalFormat): string {
  if (format === 'duration') return 'Enter a duration such as 1h 30m or 50m';
  if (format === 'time') return 'Enter a time of day such as 8:30';
  return 'Amount must be a number, 0 or more';
}

/**
 * The value a text holds, in the unit the API stores (a number; minutes for a
 * duration; minutes since midnight for a time of day). Null when empty,
 * undefined when it doesn't fit the format.
 */
export function parseValue(
  text: string,
  format: GoalFormat,
): number | null | undefined {
  const typed = text.trim().toLowerCase();
  if (typed === '') return null;
  if (format === 'number') return parseAmount(typed);
  if (format === 'time') {
    const match = /^(\d{1,2}):(\d{2})$/.exec(typed);
    if (!match) return undefined;
    const [hours, minutes] = [Number(match[1]), Number(match[2])];
    return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined;
  }
  const colon = /^(\d+):(\d{2})$/.exec(typed);
  if (colon) return Number(colon[1]) * 60 + Number(colon[2]);
  const parts = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m?)?$/.exec(typed);
  if (!parts || (parts[1] === undefined && parts[2] === undefined)) {
    return undefined;
  }
  return Number(parts[1] ?? 0) * 60 + Number(parts[2] ?? 0);
}

/** A goal's amount as it is read: a duration as "1h 30m", a time as "8:30". */
export function formatAmount(goal: YearGoal, amount: number): string {
  const unit = goal.unit ? ` ${goal.unit}` : '';
  if (goal.type !== 'average') return `${tidyNumber(amount)}${unit}`;
  const format = goalFormat(goal);
  return `${formatValue(amount, format)}${format === 'number' ? unit : ''}`;
}

/** The target in words: "30 films", "12 a month", "at most 1h a day". */
export function targetText(goal: YearGoal): string {
  const unit = goal.unit ? ` ${goal.unit}` : '';
  if (goal.type === 'steps') {
    const total = goal.steps_total ?? goal.steps?.length ?? 0;
    return total === 1 ? 'one step' : `${total} steps`;
  }
  if (goal.type === 'counter') return `${tidyNumber(goal.target)}${unit}`;
  if (goal.type === 'monthly')
    return `${tidyNumber(goal.target)}${unit} a month`;
  const direction = goal.direction === 'at_least' ? 'at least' : 'at most';
  return `${direction} ${formatAmount(goal, goal.target)}`;
}

/**
 * What is wrong with what was typed for a goal's month, or null when it can be
 * saved. An average needs a value of its format; a note alone isn't enough.
 */
export function draftProblem(
  goal: YearGoal,
  amountText: string,
  note: string,
): string | null {
  const format = goalFormat(goal);
  const value = parseValue(amountText, format);
  if (value === undefined) return formatExpectation(format);
  if (goal.type === 'average' && value === null && note.trim()) {
    return `Add a value first. ${formatExpectation(format)}`;
  }
  return null;
}

/** What an amount field holds: empty is cleared (null), a number below 0 or not a number is invalid (undefined). */
function parseAmount(text: string): number | null | undefined {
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
