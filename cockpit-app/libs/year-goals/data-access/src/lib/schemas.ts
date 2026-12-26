import { z } from 'zod';

export const GoalCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
});

const GoalStepSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  /** The month the step was done in; null while it is open. */
  done_month: z.number().int().nullable().optional(),
});

const PaceSchema = z.object({
  /** Where the goal should be by the end of this month. */
  expected: z.number(),
  /** Ahead of the plan when positive, behind when negative. */
  difference: z.number(),
  /** What is enough a month to finish in time; only when behind. */
  needed_per_month: z.number().nullable().optional(),
});

export const YearGoalSchema = z.object({
  id: z.string().uuid(),
  year: z.number().int(),
  name: z.string(),
  type: z.enum(['counter', 'monthly', 'average', 'steps']),
  target: z.number(),
  direction: z.enum(['at_least', 'at_most']).nullable().optional(),
  format: z.enum(['number', 'duration', 'time']).nullable().optional(),
  unit: z.string().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  category_name: z.string().nullable().optional(),
  starting_amount: z.number(),
  start_month: z.number().int(),
  months: z.array(
    z.object({
      month: z.number().int(),
      amount: z.number(),
      note: z.string().nullable().optional(),
    }),
  ),
  /** The steps of a goal made of steps, in order; empty for the other types. */
  steps: z.array(GoalStepSchema).optional(),
  steps_done: z.number().int().nullable().optional(),
  steps_total: z.number().int().nullable().optional(),
  /** Null for a monthly goal and an average: they have no total. */
  total: z.number().nullable().optional(),
  achieved: z.boolean(),
  best_month: z.number().int().nullable().optional(),
  /** The current month's recorded value (monthly goals and averages). */
  current_value: z.number().nullable().optional(),
  successful_months: z.number().int().nullable().optional(),
  missed_months: z.number().int().nullable().optional(),
  /** The months of the year from the goal's start month. */
  months_total: z.number().int().nullable().optional(),
  /** A yearly counter of the current year that isn't achieved or dropped. */
  pace: PaceSchema.nullable().optional(),
  dropped: z.boolean().optional(),
  drop_reason: z.string().nullable().optional(),
  /** Nothing done in the goal's year yet: shown with a 💀. */
  no_progress: z.boolean().optional(),
  /** A goal of a past year that is neither achieved nor dropped. */
  not_achieved: z.boolean().optional(),
});

export type GoalCategory = z.infer<typeof GoalCategorySchema>;
export type YearGoal = z.infer<typeof YearGoalSchema>;

export type GoalPace = z.infer<typeof PaceSchema>;
export type GoalType = YearGoal['type'];
export type GoalDirection = NonNullable<YearGoal['direction']>;
export type GoalFormat = NonNullable<YearGoal['format']>;
