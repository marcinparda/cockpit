import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Pencil, Snowflake } from 'lucide-react';
import {
  useEntryMutations,
  useFreezes,
  useHabit,
  useHabitEntries,
  useHabitStreak,
  type Habit,
  type HabitEntry,
} from '@cockpit-app/habits-data-access';
import {
  DEFAULT_SWATCH_COLOR,
  HABIT_ICONS,
  HeatmapCalendar,
  LazyValueLineChart,
  PageHeader,
  SegmentedControl,
  heatmapRange,
  SectionHeading,
  type HeatmapState,
  scheduleLabel,
} from '@cockpit-app/habits-ui';
import { Badge, Button } from '@cockpit-app/shared-react-ui';
import { HabitSheet } from './HabitSheet';
import { WithToday } from './WithToday';
import { HabitCreationSheet } from './HabitCreationSheet';
import { entryStatus } from './entryStatus';
import {
  formatFreezeRange,
  freezeStatus,
  frozenDays,
  sortFreezes,
} from './freezes';

const TIME_RANGES = ['6M', '1Y'] as const;
type TimeRange = (typeof TIME_RANGES)[number];

/** Heatmap columns (weeks) per period; drives cells shown, chart and entry list. */
const RANGE_WEEKS: Record<TimeRange, number> = {
  '6M': 26,
  '1Y': 52,
};

function buildHeatmapEntries(
  habit: Habit,
  entries: HabitEntry[],
  frozen: Set<string>,
): Record<string, HeatmapState> {
  const map: Record<string, HeatmapState> = {};
  for (const entry of entries) {
    map[entry.logged_at] = entryStatus(habit, entry);
  }
  // A frozen day holds no Entries and cannot be logged.
  for (const day of frozen) map[day] = 'frozen';
  return map;
}

function buildChartData(entries: HabitEntry[]) {
  const sorted = [...entries].sort((a, b) =>
    a.logged_at.localeCompare(b.logged_at),
  );
  return sorted.map((entry, idx) => {
    const windowStart = Math.max(0, idx - 6);
    const window = sorted.slice(windowStart, idx + 1);
    const sum = window.reduce((acc, e) => acc + (e.numeric_value ?? 0), 0);
    return {
      date: entry.logged_at.slice(5), // MM-DD
      value: entry.numeric_value ?? null,
      avg: Math.round((sum / window.length) * 10) / 10,
    };
  });
}

function entryDisplay(entry: HabitEntry): string {
  if (entry.boolean_value != null) return entry.boolean_value ? '✓' : '✗';
  if (entry.numeric_value != null) return String(entry.numeric_value);
  if (entry.text_value) return entry.text_value.slice(0, 60);
  return '—';
}

export function HabitDetailPage() {
  return (
    <WithToday>{(today) => <HabitDetailContent today={today} />}</WithToday>
  );
}

interface HabitDetailContentProps {
  today: string;
}

function HabitDetailContent({ today }: HabitDetailContentProps) {
  const { id } = useParams<{ id: string }>();
  const [timeRange, setTimeRange] = useState<TimeRange>('1Y');
  const [editOpen, setEditOpen] = useState(false);
  const [sheetDate, setSheetDate] = useState<string | null>(null);

  const habitId = id ?? '';
  const weeks = RANGE_WEEKS[timeRange];
  const dateRange = heatmapRange(weeks, today);

  const { data: habit, isLoading: habitLoading } = useHabit(habitId);
  const { data: entries = [], isLoading: entriesLoading } = useHabitEntries(
    habitId,
    dateRange,
  );
  const { upsertEntry, deleteEntry } = useEntryMutations();
  const { data: streak } = useHabitStreak(habitId);
  const { data: freezes = [] } = useFreezes();

  if (habitLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!habit) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-muted-foreground">Habit not found</p>
      </div>
    );
  }

  const IconComponent = HABIT_ICONS[habit.icon] ?? HABIT_ICONS['Star'];
  const heatmapEntries = buildHeatmapEntries(
    habit,
    entries,
    frozenDays(freezes, habit.id, dateRange.startDate, dateRange.endDate),
  );
  const habitFreezes = sortFreezes(
    freezes.filter((f) => f.habit_ids.includes(habit.id)),
    today,
  );
  const chartData = buildChartData(entries);

  function handleCellClick(date: string, state: HeatmapState) {
    if (state === 'frozen') return;
    if (habit!.type !== 'boolean') {
      setSheetDate(date);
      return;
    }
    // unlogged -> done -> not done -> unlogged
    if (state === 'unlogged') {
      upsertEntry.mutate({
        habitId: habit!.id,
        logged_at: date,
        boolean_value: true,
      });
    } else if (state === 'done') {
      upsertEntry.mutate({
        habitId: habit!.id,
        logged_at: date,
        boolean_value: false,
      });
    } else {
      const entry = entries.find((e) => e.logged_at === date);
      if (entry) deleteEntry.mutate({ habitId: habit!.id, entryId: entry.id });
    }
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-6">
      <PageHeader
        title={habit.name}
        description={[
          habit.category_name,
          scheduleLabel(habit.schedule_interval_days),
        ]
          .filter(Boolean)
          .join(' · ')}
        leading={
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: habit.color ?? DEFAULT_SWATCH_COLOR }}
          >
            <IconComponent size={22} color="white" aria-hidden="true" />
          </div>
        }
        actions={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setEditOpen(true)}
            className="rounded-full"
            aria-label="Edit habit"
          >
            <Pencil size={18} aria-hidden="true" />
          </Button>
        }
      />
      <div className="grid grid-cols-3 gap-3 rounded-xl border p-4">
        <div className="flex flex-col items-center">
          <span className="text-2xl font-bold">
            {streak?.current_streak ?? habit.current_streak}
          </span>
          <span className="text-muted-foreground text-xs">Current streak</span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-2xl font-bold">
            {streak?.best_streak ?? habit.best_streak}
          </span>
          <span className="text-muted-foreground text-xs">Best streak</span>
        </div>
        <div className="flex flex-col items-center">
          <Badge
            className="rounded-full px-2 py-1 text-white capitalize"
            style={{ backgroundColor: habit.color ?? DEFAULT_SWATCH_COLOR }}
          >
            {habit.streak_mode}
          </Badge>
          <span className="text-muted-foreground text-xs">Mode</span>
        </div>
      </div>
      <SegmentedControl
        options={TIME_RANGES}
        value={timeRange}
        onChange={setTimeRange}
        aria-label="Time range"
      />
      {entriesLoading ? (
        <div className="flex h-32 items-center justify-center">
          <p className="text-muted-foreground text-sm">Loading data...</p>
        </div>
      ) : (
        <>
          <div className="rounded-xl border p-4">
            <HeatmapCalendar
              entries={heatmapEntries}
              today={today}
              color={habit.color ?? DEFAULT_SWATCH_COLOR}
              weeks={weeks}
              onCellClick={handleCellClick}
            />
          </div>
          {habit.type === 'numeric' && (
            <div className="rounded-xl border p-4">
              <LazyValueLineChart
                data={chartData}
                targetValue={habit.target_value ?? undefined}
                color={habit.color ?? DEFAULT_SWATCH_COLOR}
              />
            </div>
          )}
          {habit.type === 'text' && (
            <div className="flex flex-col gap-2 rounded-xl border p-4">
              <SectionHeading variant="subsection">
                Journal entries
              </SectionHeading>
              {entries.length === 0 ? (
                <p className="text-muted-foreground text-sm">No entries yet</p>
              ) : (
                [...entries]
                  .sort((a, b) => b.logged_at.localeCompare(a.logged_at))
                  .slice(0, 20)
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start gap-2 text-sm"
                    >
                      <span className="text-muted-foreground w-24 shrink-0">
                        {entry.logged_at}
                      </span>
                      <span>{entry.text_value ?? '—'}</span>
                    </div>
                  ))
              )}
            </div>
          )}
        </>
      )}
      {habitFreezes.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border p-4">
          <SectionHeading variant="subsection">Streak freezes</SectionHeading>
          {habitFreezes.map((freeze) => (
            <Link
              key={freeze.id}
              to={`/settings/freezes/${freeze.id}`}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Snowflake
                  size={14}
                  className="shrink-0 text-sky-600"
                  aria-hidden="true"
                />
                <span className="font-medium">
                  {formatFreezeRange(freeze.start_date, freeze.end_date)}
                </span>
                {freeze.reason && (
                  <span className="text-muted-foreground truncate">
                    {freeze.reason}
                  </span>
                )}
              </span>
              <span className="text-muted-foreground shrink-0 text-xs capitalize">
                {freezeStatus(freeze, today)}
              </span>
            </Link>
          ))}
        </div>
      )}
      {habit.type !== 'text' && (
        <div className="flex flex-col gap-2 rounded-xl border p-4">
          <SectionHeading variant="subsection">Recent entries</SectionHeading>
          {entries.length === 0 ? (
            <p className="text-muted-foreground text-sm">No entries yet</p>
          ) : (
            [...entries]
              .sort((a, b) => b.logged_at.localeCompare(a.logged_at))
              .slice(0, 10)
              .map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="text-muted-foreground">
                    {entry.logged_at}
                  </span>
                  <span className="font-medium">{entryDisplay(entry)}</span>
                </div>
              ))
          )}
        </div>
      )}
      {sheetDate && (
        <HabitSheet
          habit={habit}
          date={sheetDate}
          entry={entries.find((e) => e.logged_at === sheetDate) ?? null}
          onClose={() => setSheetDate(null)}
        />
      )}
      {editOpen && (
        <HabitCreationSheet
          onClose={() => setEditOpen(false)}
          editHabit={habit}
        />
      )}
    </div>
  );
}
