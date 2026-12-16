import { z } from 'zod';
import type { VapidPublicKeyResponse } from '@cockpit-app/api-types';

export const HabitCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  color: z.string().optional(),
  created_at: z.string().datetime().optional(),
  updated_at: z.string().datetime().optional(),
});

export const HabitSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  icon: z.string().default('Star'),
  color: z.string().nullable().optional(),
  type: z.enum(['boolean', 'numeric', 'text']).default('boolean'),
  streak_mode: z.enum(['none', 'soft', 'hard']).default('soft'),
  current_streak: z.number().default(0),
  best_streak: z.number().default(0),
  description: z.string().optional(),
  category_id: z.string().uuid().nullable().optional(),
  category_name: z.string().nullable().optional(),
  schedule_interval_days: z.number().int().min(1).default(1),
  created_on: z.string().nullable().optional(),
  schedules: z
    .array(
      z.object({ start_date: z.string(), interval_days: z.number().int() }),
    )
    .default([]),
  target_value: z.number().nullable().optional(),
  unit: z.string().nullable().optional(),
  is_active: z.boolean().default(true),
  is_archived: z.boolean().default(false),
  archived_at: z.string().nullable().optional(),
  sort_order: z.number().default(0),
  today_entry: z
    .object({
      id: z.string().uuid(),
      habit_id: z.string().uuid(),
      logged_at: z.string(),
      boolean_value: z.boolean().nullable().optional(),
      numeric_value: z.number().nullable().optional(),
      numeric_unit: z.string().nullable().optional(),
      text_value: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  created_at: z.string().datetime().optional(),
  updated_at: z.string().datetime().optional(),
});

export const HabitEntrySchema = z.object({
  id: z.string().uuid(),
  habit_id: z.string().uuid(),
  user_id: z.string().uuid(),
  logged_at: z.string(),
  boolean_value: z.boolean().nullable().optional(),
  numeric_value: z.number().nullable().optional(),
  numeric_unit: z.string().nullable().optional(),
  text_value: z.string().nullable().optional(),
});

export const StreakFreezeSchema = z.object({
  id: z.string().uuid(),
  start_date: z.string(),
  end_date: z.string(),
  habit_ids: z.array(z.string().uuid()),
  reason: z.string().nullable().optional(),
});

export const StreakResponseSchema = z.object({
  current_streak: z.number(),
  best_streak: z.number(),
  last_period_completed: z.boolean(),
});

export const PresetHabitSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  icon: z.string(),
  type: z.string(),
  category_key: z.string(),
  color: z.string().optional().nullable(),
  default_interval_days: z.number().int().min(1),
  default_target_value: z.number().optional().nullable(),
  default_target_unit: z.string().optional().nullable(),
  sort_order: z.number(),
});

export const UserHabitSettingsSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  push_subscription: z.record(z.string(), z.unknown()).nullable().optional(),
  notifications_enabled: z.boolean(),
  reminder_time: z.string().nullable().optional(),
  timezone: z.string().nullable().optional(),
});

export const VapidPublicKeySchema = z.object({
  public_key: z.string(),
}) satisfies z.ZodType<VapidPublicKeyResponse>;

export type Habit = z.infer<typeof HabitSchema>;
export type HabitType = Habit['type'];
export type StreakMode = Habit['streak_mode'];
export type HabitCategory = z.infer<typeof HabitCategorySchema>;
export type HabitEntry = z.infer<typeof HabitEntrySchema>;
export type StreakFreeze = z.infer<typeof StreakFreezeSchema>;
export type StreakResponse = z.infer<typeof StreakResponseSchema>;
export type PresetHabit = z.infer<typeof PresetHabitSchema>;
export type UserHabitSettings = z.infer<typeof UserHabitSettingsSchema>;

const ReportStreakLineSchema = z.object({
  current: z.number(),
  best: z.number(),
  broken: z.array(z.number()),
  frozen: z.number().default(0),
});

export const HabitReportSchema = z.object({
  from_date: z.string(),
  to_date: z.string(),
  previous_from_date: z.string(),
  previous_to_date: z.string(),
  summary: z.object({
    done: z.number(),
    due: z.number(),
    rate: z.number().nullable(),
    previous_rate: z.number().nullable(),
    change_pp: z.number().nullable(),
    perfect_days: z.number(),
  }),
  habits: z.array(
    z.object({
      habit_id: z.string(),
      name: z.string(),
      icon: z.string(),
      color: z.string().nullable().optional(),
      done: z.number(),
      due: z.number(),
      rate: z.number().nullable(),
      previous_due: z.number(),
      change: z.number().nullable(),
      is_new: z.boolean(),
      streak: ReportStreakLineSchema.nullable(),
    }),
  ),
  numbers: z.array(
    z.object({
      habit_id: z.string(),
      name: z.string(),
      icon: z.string(),
      unit: z.string().nullable(),
      total: z.number(),
      average: z.number().nullable(),
      days_at_target: z.number().nullable(),
    }),
  ),
  journal: z.array(
    z.object({
      habit_id: z.string(),
      name: z.string(),
      icon: z.string(),
      entries: z.array(z.object({ date: z.string(), text: z.string() })),
    }),
  ),
});

export type HabitReport = z.infer<typeof HabitReportSchema>;
