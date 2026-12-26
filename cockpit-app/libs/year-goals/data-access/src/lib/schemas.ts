import { z } from 'zod';

export const GoalCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
});

export const GoalStepSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  /** The month the step was done in; null while it is open. */
  done_month: z.number().int().nullable().optional(),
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
});

export type GoalCategory = z.infer<typeof GoalCategorySchema>;
export type GoalStep = z.infer<typeof GoalStepSchema>;
export type YearGoal = z.infer<typeof YearGoalSchema>;

export type GoalType = YearGoal['type'];
export type GoalDirection = NonNullable<YearGoal['direction']>;
export type GoalFormat = NonNullable<YearGoal['format']>;
