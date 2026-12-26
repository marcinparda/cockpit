import { z } from 'zod';

export const GoalCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
});

export const YearGoalSchema = z.object({
  id: z.string().uuid(),
  year: z.number().int(),
  name: z.string(),
  type: z.literal('counter'),
  target: z.number(),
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
  total: z.number(),
  achieved: z.boolean(),
  best_month: z.number().int().nullable().optional(),
});

export type GoalCategory = z.infer<typeof GoalCategorySchema>;
export type YearGoal = z.infer<typeof YearGoalSchema>;
