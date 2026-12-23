import { expect, type Locator, type Page } from '@playwright/test';
import { HABITS_API_ENDPOINTS } from './endpoints';

/** The API the Habits App calls in dev (`environments.apiUrl`). */
export const API_URL = `http://localhost:8000${HABITS_API_ENDPOINTS.habits()}`;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ApiHabit {
  id: string;
  name: string;
  is_archived: boolean;
}

export interface ApiEntry {
  id: string;
  logged_at: string;
  boolean_value: boolean | null;
  numeric_value: number | null;
}

/**
 * A Habit name under its own prefix, so a test's Habits never meet another test's or an earlier
 * run's. The journey name keeps it readable in the PR clips.
 */
export function uniqueHabitName(journey: string): string {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  return `e2e-${journey}-${id}`;
}

/** `YYYY-MM-DD` of a day in UTC, the zone the browser runs in (see playwright.config.ts). */
function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayKey(): string {
  return dateKey(new Date());
}

export function yesterdayKey(): string {
  return dateKey(new Date(Date.now() - MS_PER_DAY));
}

/**
 * Waits out the minute around UTC midnight, so "today" and "yesterday" are the same days when
 * the test starts and when it asserts. Call it first in a day-dependent test. Browser and API
 * both run on UTC, so no other boundary matters: Previous day crosses a week boundary on its own.
 */
export async function avoidMidnight(): Promise<void> {
  const msIntoDay = Date.now() % MS_PER_DAY;
  const guard = 60_000;
  if (msIntoDay < guard) {
    await new Promise((resolve) => setTimeout(resolve, guard - msIntoDay));
  } else if (msIntoDay > MS_PER_DAY - guard) {
    await new Promise((resolve) =>
      setTimeout(resolve, MS_PER_DAY - msIntoDay + guard),
    );
  }
}

/** Creates a Habit through the API with the logged-in page's Session cookies. */
export async function createHabit(
  page: Page,
  name: string,
  type: 'boolean' | 'numeric' = 'boolean',
): Promise<ApiHabit> {
  const response = await page.request.post(API_URL, {
    data: { name, type, icon: 'Star', schedule_interval_days: 1 },
  });
  expect(response.ok()).toBe(true);
  return response.json();
}

/** Every Habit of the user, archived or not. */
export async function listHabits(page: Page): Promise<ApiHabit[]> {
  const response = await page.request.get(`${API_URL}?archived=all`);
  expect(response.ok()).toBe(true);
  return response.json();
}

/** Every Entry of a Habit. */
export async function getEntries(
  page: Page,
  habit: ApiHabit,
): Promise<ApiEntry[]> {
  const response = await page.request.get(`${API_URL}/${habit.id}/entries`);
  expect(response.ok()).toBe(true);
  return response.json();
}

/** Today's row of a Habit. */
export function todayRow(page: Page, habit: Pick<ApiHabit, 'name'>): Locator {
  return page.getByTestId('log-row').filter({ hasText: habit.name });
}

const COUNT = /^\d+\/\d+$/;

/** A Today row's ✓ button. */
export function doneButton(page: Page, habit: Pick<ApiHabit, 'name'>): Locator {
  return todayRow(page, habit).getByRole('button', {
    name: `Mark ${habit.name} done`,
  });
}

/** The "x/y" count in Today's header, as numbers. */
export async function dayCount(
  page: Page,
): Promise<{ done: number; total: number }> {
  const text = await page.getByText(COUNT).textContent();
  const [done, total] = (text ?? '').split('/').map(Number);
  return { done, total };
}

export interface ApiFreeze {
  id: string;
  start_date: string;
  end_date: string;
  habit_ids: string[];
  reason: string | null;
}

/** Every Streak freeze of the user. */
export async function listFreezes(page: Page): Promise<ApiFreeze[]> {
  const response = await page.request.get(`${API_URL}/freezes`);
  expect(response.ok()).toBe(true);
  return response.json();
}

/**
 * Deletes every Streak freeze, so one test's freeze never freezes the next test's Habits
 * (the tests share the admin's data). Call it in an `afterEach`.
 */
export async function deleteAllFreezes(page: Page): Promise<void> {
  for (const freeze of await listFreezes(page)) {
    await page.request.delete(`${API_URL}/freezes/${freeze.id}`);
  }
}

/** Logs a done Entry for a Habit on a day through the API. */
export async function logDone(
  page: Page,
  habit: ApiHabit,
  day: string,
): Promise<void> {
  const response = await page.request.post(`${API_URL}/${habit.id}/entries`, {
    data: { logged_at: day, boolean_value: true },
  });
  expect(response.ok()).toBe(true);
}

/** Opens Settings → Streak freezes and starts the New freeze wizard. */
export async function openNewFreezeWizard(page: Page): Promise<void> {
  await page.goto('/settings');
  await page.getByRole('link', { name: /Streak freezes/ }).click();
  await page.getByRole('button', { name: '+ New freeze' }).click();
  await expect(page.getByRole('dialog', { name: 'New freeze' })).toBeVisible();
}

/** Wizard step 2: select exactly the given Habits, whatever the other Habits are. */
export async function selectOnlyHabits(
  page: Page,
  habits: Pick<ApiHabit, 'name'>[],
): Promise<void> {
  await page.getByRole('button', { name: 'None' }).click();
  for (const habit of habits) {
    await page.getByLabel(habit.name).check();
  }
}
