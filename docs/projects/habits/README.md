# habits

React 19 habit tracker. Part of the `cockpit-app` Nx monorepo (`apps/habits/`).

- **Port**: 4208 (prod container `habits`, image `ghcr.io/marcinparda/cockpit-habits:latest`, `habits.parda.me`)
- **State**: TanStack Query for server state; service worker registered for push notifications
- **Deployment**: independent Docker container (pinned `nginx` Alpine, SPA fallback), `linux/arm64`
- **Layout**: `App` wraps everything in `RequireUser` (`shared-react-feature`; no session → redirect to Login). `AppLayout` renders the shared **App shell** (`AppShell` from `shared-react-ui`, `UserMenu` in its user area) around all routes (content capped at 1920px, centered). Nav items live in `app/navItems.tsx`; the shell shows them in the header from `md:` up and as a fixed bottom nav below `md:`. The logo links to the Dashboard.

- **Code layout**: the App folder holds only providers (`main.tsx`) and composition (`app/`: `RequireUser`, router, `AppLayout`, nav items). Pages and data-connected sheets live in `habits-feature` (`libs/habits/feature`), presentational components plus icon/colour sets and date helpers in `habits-ui` (`libs/habits/ui`, pure), and schemas, endpoints, hooks and `fetchVapidPublicKey` (through `baseApi` with `withRedirect: false`: a 401 gets one token refresh but never a logout, and every failure shows one fixed message) in `habits-data-access` (`libs/habits/data-access`; mock factories in its test-only `/testing` entry point). Page titles use `PageHeader` and section titles `SectionHeading` (`habits-ui`). Sheets use `Sheet` (`habits-ui` until a second App needs it; it is Radix Dialog: Escape/overlay close, focus trap, scroll lock; it stacks at z-60 above the z-50 bottom nav). A text Habit's diary saves on blur and again on close if the text changed, because Escape and overlay close unmount the sheet before the textarea blurs. Buttons, inputs, selects, the diary `Textarea` and the creation sheet's `TabBar` come from `shared-react-ui`.

Same pattern as `cockpit` (Vite + TanStack Query + shadcn/ui + Tailwind CSS v4), plus a service worker for push. See [`../cockpit/architecture.md`](../cockpit/architecture.md) for the full monorepo layout and [`docs/standards/frontend/architecture.md`](../../standards/frontend/architecture.md) for cross-app conventions.

## "Today" in the app

Every Habits screen works out "today" in the Settings timezone, the day the API uses, never from the device clock: `useToday` (`habits-feature`) returns it as a date key (`undefined` while Settings load) and `WithToday` holds a page back until it is known. Today, Freezes, the freeze wizard, Report and Habit detail get it through `WithToday`; Settings reads `useToday` directly and the heatmap (`HeatmapCalendar`, `heatmapRange`) takes `today` as a prop. When Settings hold no timezone, `useToday` saves the device's once (`PATCH` with `timezone` only); a saved timezone is never overwritten. If Settings can't be loaded, screens fall back to the device's timezone.

## Today page

Row list grouped by category, built on the shared `LogRow` (`@cockpit-app/shared-react-ui`, presentational: icon, title, 3-state `done | notDone | unset`, ✗/✓ + row-click callbacks). Habit rules live in `TodayPage` (`habits-feature`):

- **Day selector**: `DayStrip` (`habits-ui`) (Mon–Sun strip, `‹ ›`, "Today" jump, future days disabled, per-day full/partial/empty). Selected day drives header label, `x/y`, all-done banner, confetti and every `logged_at`.
- **Dates**: built from local parts (`habits-ui` `utils/date.ts`), never `toISOString()` (UTC off-by-one).
- **Habits list**: `useHabits` fetches with `archived=all` (the API hides archived Habits by default); Today filters them out, the Habits page's "Show archived" shows them.
- **Data**: one `GET /api/v1/habits/entries?start_date&end_date` per visible week (`useEntriesByRange`, key `['habits','entries',start,end]`, refreshed by entry mutations via `['habits']`).
- **✓/✗**: boolean ✓ → `boolean_value:true`, ✗ → `false`, tapping the active button deletes the Entry. Numeric/text ✓ opens `HabitSheet` for the selected date; ✗ upserts `boolean_value:false` (API accepts it on any type, counts as not done) and **replaces** any existing numeric/text value.
- **Frozen**: a Habit frozen on the selected day shows as a frozen row and is left out of `x/y`, the all-done banner and the day strip's completion.
- Row tap opens the Habit detail page (no long-press).

## Habit detail heatmap

`HeatmapCalendar` (`habits-ui`) is a grid of buttons (weeks set by the period) (`role="gridcell"`), shown for every Habit type. Per-date state is `done | notDone | unlogged | frozen` (done = filled, not done = solid red, unlogged = faint grey, frozen = ice blue and not clickable) with a legend under the grid; days after today (rest of the current week) are not rendered. `HabitDetailPage` (`habits-feature`) owns the rules:

- **Period**: 6M/1Y = 26/52 weeks (default 1Y). The period sets cells shown, fetched range (`heatmapRange(weeks)`), chart and entry list. Cells are a fixed 20px for every period; the grid is right-aligned and wider periods scroll horizontally, pinned to the latest week. A numeric Habit's chart (`ValueLineChart`) is a line with a point per entry in the Habit's colour; its Y axis fits the values and always includes the target (a dashed line), and a thinner, lighter line without points is the average of the last 7 entries.
- **Boolean click**: cycles unlogged → done (`boolean_value:true`) → not done (`false`) → unlogged (delete Entry).
- **Numeric/text click**: opens `HabitSheet` for that date.
- Mutations invalidate `['habits']` and `['habit', id]`, refreshing heatmap, streak and Today page.

## Schedules and Periods

A Habit's Schedule is "once every N days" (`habit_schedules`: `start_date`, `interval_days`; daily 1, weekly 7, monthly 30); see [ADR 0011](../../adr/0011-habit-schedules-are-every-n-days-periods.md). The API takes and returns `schedule_interval_days` (the current Schedule) and also exposes `created_on` (the first Schedule's start, the creation day in the User's Settings timezone, UTC when none) and `schedules` (the history). The creation sheet picks N with a number field and daily / weekly / monthly shortcuts; the detail page shows the Schedule label.

- **Periods**: `streaks.py` builds them from the Schedule history (`build_periods`, `current_period`): Period _k_ is `[start + N·(k−1), start + N·k − 1]`, no ISO weeks. A Period is completed by one done Entry on any of its days; a Period is frozen only when **every** day of it is frozen for the Habit (see [Streak freezes](#streak-freezes)).
- **Changing the Schedule** (`PATCH` with `schedule_interval_days`) starts a new Schedule today in the User's timezone; a change on the day the latest Schedule started (including the creation day) replaces it, and changing back to the previous N on that day removes it. Streak calculations use "today" in the User's timezone. The Period the change cuts short is clipped at the change and counts only if completed. Streaks run across Schedules as one sequence.
- **Habit list**: `GET /habits` is one service call (`service.list_habits_with_status`): each Habit with today's Entry, category name and current/best Streak. Today's Entry and the Streak use the same "today" (User timezone). `GET /habits/entries` goes through `service.list_entries_for_user`, which returns 422 when `end_date` is before `start_date`.
- **Migrations** `3f1a9c4e7b21` (table), `4b2d8e6f1a93` (backfill) and `5c7e0a3d9f48` (drop the old columns) turned each old frequency into one Schedule starting on the Habit's creation day (`custom_days_per_week` X → ⌊7/X⌋); stored `best_streak` is untouched.

## Streak freezes

A Streak freeze is an inclusive date range (`start_date` ≤ `end_date`, in the User's Settings timezone) over one or more Habits with an optional `reason` (max 500 chars); terms in [`CONTEXT.md`](../../../CONTEXT.md), rules in [ADR 0012](../../adr/0012-streak-freezes-replace-entries-and-freeze-whole-periods-only.md). Storage: `habit_streak_freezes` (user, range, reason) and `habit_streak_freeze_habits` (freeze, Habit; both `ON DELETE CASCADE`, so deleting a Habit removes it from its freezes and `repository.delete_habit` deletes freezes left empty). Migration `8a3c5e7b9d21` dropped the old per-day table without migrating it.

- **API** (`habits` + the CRUD action; all under `/api/v1/habits/freezes`, owned by the User, not nested under a Habit): `GET` lists, `POST` creates, `PUT /{freeze_id}` replaces dates, Habits and reason, `DELETE /{freeze_id}` deletes. Response: `id`, `start_date`, `end_date`, `habit_ids`, `reason`. 422 for `end_date` before `start_date`, no Habits, a range over 3660 days, or a newly added archived Habit (an archived Habit already on the freeze may stay); 404 for another User's Habit or freeze. There is no cap on how many freezes exist; they may overlap.
- **Entries**: create and update delete, in the same transaction, every Entry of the freeze's Habits on its days (`repository.save_freeze`). The wizard finds them first with `GET /habits/entries` over the range. `POST /habits/{id}/entries` on a frozen day for that Habit returns 422. Shrinking or deleting a freeze restores nothing.
- **Periods**: `calculate_streak` and the report take per-Habit frozen _dates_ (ranges expanded by `repository.get_frozen_dates_by_habit`); a Period is frozen only when every day of it is in the set. A frozen Period neither counts nor breaks the Streak (soft grace unchanged), is not due in the report, and the report's streak line counts it as `frozen`. The Daily reminder skips Habits frozen today.
- **UI**: Settings → **Streak freezes** (`/settings/freezes`, counts "1 active · 1 upcoming") opens `FreezesPage`: a timeline of freeze bars per Habit around today, then a table (active, upcoming soonest first, past most recent first; dates, Habits, reason, badge). `+ New freeze` and tapping a freeze open `FreezeWizardPage` (`/settings/freezes/new`, `/settings/freezes/:id`), a full-screen three-step wizard — Dates (from/to, quick picks, day count), Habits (All/None, then one `HabitCheckboxRow` per Habit: its icon on its colour, name, an Archived badge when archived, and a `CheckboxInput` tick box; active Habits selected by default), Reason (summary, Save, and Delete when editing) — with an overwrite warning listing the Entries to be removed before saving. Today shows a frozen Habit as a blue `LogRow` (`frozen`) with an ice icon, "Frozen until <end> · <reason>" and disabled ✗/✓, outside the day's done/total. The detail heatmap shows frozen days in ice blue (`FROZEN_COLOR`, legend entry, not clickable) and the detail page lists the Habit's freezes, each linking to its wizard. Hooks: `useFreezes`, `useCreateFreeze`, `useUpdateFreeze`, `useDeleteFreeze`.

## Habit report

The **Report** tab (`/report`, `BarChart` icon; `/stats` redirects to it) replaces the old Stats page. It covers a **Report period** held in the URL (`?from=YYYY-MM-DD&to=YYYY-MM-DD`); missing or invalid params, a `to` after today or a `from` after `to` fall back to the 1st of the current month through today (`reportPeriod.ts`). Two date inputs (From, To) choose it. Terms: [`CONTEXT.md`](../../../CONTEXT.md) (Habit report, Report period, Perfect day, Archived habit).

- **API**: `GET /api/v1/habits/report?from=&to=` (`habits` + `read`; 422 when `to` is after today in the User's timezone or before `from`), computed by the pure `report.build_report` from the `streaks` module's Periods. The four `/habits/stats/*` endpoints are gone.
- **Counting**: one unit of due per Period, done when any Entry on any of its days is done (entries outside the range count). Every Period overlapping the range counts, including the one in progress at `to`. A frozen Period (every day frozen), or a Period cut short by a Schedule change or by the archive day, is due only when completed. The previous period is the equal-length range just before `from`, under the same rules; the count change is `new` when nothing was due then. The ring is Σ done ÷ Σ due over all listed Habits, with the pp change against the previous period.
- **Archived habits**: `habits.archived_at` (migration `6d8f1b2a4c59`, backfill `7e9a2c3b5d60`) is set to today in the User's timezone when archiving and cleared when unarchiving; the migration backfilled archived Habits with their last Entry's date (creation day without Entries). A Habit is listed when it existed during any part of the range (`created_on <= to` and `archived_at` unset or after `from`); no Period is due from the archive day on.
- **Perfect day**: every Habit whose Period covers the day has that Period completed; Habits drop out when their Period is not due (every day frozen, cut) or they did not exist / were archived; a day nothing covers is never perfect.
- **Contents**: summary ring, pp change and perfect days; Habits sorted by rate (nothing due last) with `done/due`, a rate bar, the count change and a streak line (streak at `to`, best within the range, lengths of streaks broken inside it, and `frozen N` — the Habit's frozen Periods in the range, shown only when N > 0, on screen and in the Markdown copy, e.g. `streak 4, best 6, frozen 2`; none for Streak mode `none`); Numbers per numeric Habit (total, average per logged day, days at or above the target); Journal per text Habit. **Copy as Markdown** copies the whole report (`reportMarkdown.ts`); each journal also has its own.

## Daily reminder

One push per user per day, configured on the Settings page next to the Push toggle (`SettingsPage` in `habits-feature`): a 24h clock dial time picker, hour then minute in 5-minute marks (clearable) and an IANA timezone. The timezone defaults to the browser's: saved on first load of any Habits screen when none is set (see "Today" in the app). Both persist via `PATCH /api/v1/habits/settings` (`reminder_time`, `timezone`; `null` clears) on `user_habit_settings`; there are no per-Habit reminder fields.

- **Scheduler**: `core/scheduler.py` runs `push_notification_service.send_due_push_notifications` every minute. It iterates users with a reminder time and sends when notifications are enabled, a push subscription is stored, local time is within 5 minutes after the reminder time (tolerates a late tick) and `last_reminder_sent_on` is not today's local date (that column enforces once per local day).
- **Skip rules**: no push when every non-archived Habit's current Period is already completed, or no Habit exists. Each skip is logged with its reason (INFO for habits-based skips, DEBUG for the rest); sends are logged at INFO.
- **Send path**: `pywebpush` runs in `asyncio.to_thread`. HTTP 404/410 from the push service clears the subscription and disables notifications; other failures log status and body and leave state untouched (retried on the next tick inside the window).
- **Client**: `public/sw.js` shows the notification; clicking opens `/today`.
- **VAPID config**: `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, and `VAPID_CONTACT` (the `sub` claim, default `mailto:admin@parda.me`). See [`docs/deployment/GITHUB_SECRETS.md`](../../deployment/GITHUB_SECRETS.md).
- **Scaling note**: the per-minute poll over all users with a reminder time is deliberate for a single-user/small deployment (simple, self-healing after restarts, safe with multiple workers thanks to `last_reminder_sent_on`). For many users, rebuild it as per-user scheduled jobs (`CronTrigger` in the user's timezone, registered on startup and on settings changes) or narrow the query by due window, and add catch-up for sends missed during restarts.

## Journey tests

`apps/habits-e2e` (Playwright, copied from `store-e2e`), both tiers against the API stack, logged in through Login as the seeded admin. Run: `npx nx e2e habits-e2e` with `make e2e-stack` up; see [Running Journey Tests](../../standards/testing/test-writing.md#running-journey-tests).

- One worker, browser in UTC: every test uses the admin's Habits, so Today's x/y and the reminder are shared, and the API's "today" is UTC. Each test creates its Habits under a unique `e2e-<journey>-…` name (`src/habits.ts`); day-dependent tests wait out the minute around UTC midnight.
- Create a Habit: it shows on the Habits page and on Today; submitting without a name shows "Name is required" and creates nothing.
- Log a Habit on Today: ✓ marks a yes/no Habit done, raises x/y and survives a reload; the active ✓ again clears it; ✓ on a numeric Habit opens the Habit sheet and saves the value; a past day picked in the day strip gets the log. Mocked E2E (`log.mocked-e2e.spec.ts`): the Entry POST fails, the Habit isn't marked done.
- Track a Habit on its detail page: heatmap cells cycle done → not done → unlogged and the current streak follows; an unknown id shows "Habit not found".
- Streak freezes (`freeze-*.spec.ts`; every test deletes all freezes afterwards, since a freeze would freeze other tests' Habits): a freeze over today lists as active and freezes its Habits on Today with disabled buttons, an end before the start or no Habit blocks the wizard; freezing a logged day warns, confirming removes the Entry and Back keeps it; editing removes a Habit from a freeze and deleting frees the rest. Mocked E2E: the PUT fails, the wizard shows the error and the freeze is unchanged.
- Archive a Habit: it leaves Today and the Habits list and shows under "show archived". Mocked E2E: the PATCH fails, the Habit stays.
- Set a daily reminder: the time saved in Settings survives a reload. Mocked E2E: the PATCH fails, "Couldn't save your settings" shows and the old time stays.
- Read the Habit report: `/stats` redirects to `/report`, a Habit logged today shows `1/1`, a range chosen with the From and To inputs lands in the URL and changes the rows, Copy as Markdown puts the report on the clipboard.
- Open Habits logged out: no Session sends you to Login.

Not covered: push notifications, category management, drag-to-reorder.
