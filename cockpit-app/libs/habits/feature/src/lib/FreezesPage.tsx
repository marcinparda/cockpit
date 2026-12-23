import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, Snowflake } from 'lucide-react';
import {
  useFreezes,
  useHabits,
  type Habit,
  type StreakFreeze,
} from '@cockpit-app/habits-data-access';
import { addDays, PageHeader, SectionHeading } from '@cockpit-app/habits-ui';
import { Badge, Button } from '@cockpit-app/shared-react-ui';
import {
  dayCount,
  formatFreezeRange,
  freezeStatus,
  sortFreezes,
  type FreezeStatus,
} from './freezes';
import { WithToday } from './WithToday';

/** The timeline shows three weeks back and five weeks ahead of today. */
const DAYS_BACK = 21;
const DAYS_AHEAD = 35;

const BADGE_CLASS: Record<FreezeStatus, string> = {
  active: 'bg-sky-500 text-white',
  upcoming: 'bg-sky-100 text-sky-800',
  past: 'bg-muted text-muted-foreground',
};

interface StatusBadgeProps {
  status: FreezeStatus;
}

function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <Badge className={`rounded-full capitalize ${BADGE_CLASS[status]}`}>
      {status}
    </Badge>
  );
}

interface TimelineProps {
  habits: Habit[];
  freezes: StreakFreeze[];
  today: string;
}

function Timeline({ habits, freezes, today }: TimelineProps) {
  const navigate = useNavigate();
  const from = addDays(today, -DAYS_BACK);
  const to = addDays(today, DAYS_AHEAD);
  const span = dayCount(from, to);
  const pos = (day: string) =>
    ((dayCount(from, day < from ? from : day > to ? to : day) - 1) / span) *
    100;
  const todayX = pos(today);
  // Archived Habits show only while a freeze still names them.
  const rows = habits.filter(
    (h) => !h.is_archived || freezes.some((f) => f.habit_ids.includes(h.id)),
  );

  return (
    <div className="flex flex-col gap-1" aria-label="Freeze timeline">
      {rows.map((habit) => (
        <div key={habit.id} className="flex h-8 items-center gap-2">
          <span className="w-24 shrink-0 truncate text-xs">{habit.name}</span>
          <div className="bg-muted/40 relative h-full flex-1 rounded">
            {freezes
              .filter(
                (f) =>
                  f.habit_ids.includes(habit.id) &&
                  f.end_date >= from &&
                  f.start_date <= to,
              )
              .map((f) => {
                const left = pos(f.start_date);
                const width = pos(f.end_date) - left + 100 / span;
                return (
                  <button
                    key={f.id}
                    type="button"
                    data-testid="timeline-bar"
                    title={`${formatFreezeRange(f.start_date, f.end_date)} ${f.reason ?? ''}`}
                    aria-label={`Freeze ${formatFreezeRange(f.start_date, f.end_date)} for ${habit.name}`}
                    onClick={() => void navigate(`/settings/freezes/${f.id}`)}
                    className={`absolute top-1 bottom-1 overflow-hidden rounded ${
                      freezeStatus(f, today) === 'past'
                        ? 'bg-sky-200 dark:bg-sky-900'
                        : 'bg-sky-400'
                    }`}
                    style={{ left: `${left}%`, width: `${width}%` }}
                  />
                );
              })}
            <span
              aria-hidden="true"
              className="bg-foreground absolute top-0 bottom-0 w-px"
              style={{ left: `${todayX}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function FreezesPage() {
  return <WithToday>{(today) => <FreezesContent today={today} />}</WithToday>;
}

interface FreezesContentProps {
  today: string;
}

function FreezesContent({ today }: FreezesContentProps) {
  const navigate = useNavigate();
  const { data: freezes = [], isLoading } = useFreezes();
  const { data: habits = [] } = useHabits();
  const habitName = (id: string) =>
    habits.find((h) => h.id === id)?.name ?? 'Deleted habit';

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  const sorted = sortFreezes(freezes, today);

  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <Link
        to="/settings"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft size={16} aria-hidden="true" />
        Settings
      </Link>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Snowflake className="text-sky-600" size={22} aria-hidden="true" />
            Streak freezes
          </span>
        }
        actions={
          <Button
            type="button"
            onClick={() => void navigate('/settings/freezes/new')}
          >
            + New freeze
          </Button>
        }
      />

      {freezes.length === 0 ? (
        <p
          data-testid="freezes-empty"
          className="text-muted-foreground py-8 text-center text-sm"
        >
          No freezes yet. Freeze habits for a holiday or a break and keep your
          streaks.
        </p>
      ) : (
        <>
          <Timeline habits={habits} freezes={freezes} today={today} />
          <SectionHeading variant="group" className="pt-2">
            All freezes
          </SectionHeading>
          <table className="w-full text-sm">
            <tbody>
              {sorted.map((f) => {
                const status = freezeStatus(f, today);
                return (
                  <tr
                    key={f.id}
                    data-testid="freeze-row"
                    className={`hover:bg-muted/50 border-b ${status === 'past' ? 'text-muted-foreground' : ''}`}
                  >
                    <td className="py-2">
                      <Link
                        to={`/settings/freezes/${f.id}`}
                        className="block font-medium"
                      >
                        {formatFreezeRange(f.start_date, f.end_date)}
                      </Link>
                    </td>
                    <td className="px-2 text-xs">
                      {f.habit_ids.map(habitName).join(', ')}
                    </td>
                    <td className="px-2 text-xs">{f.reason}</td>
                    <td className="text-right">
                      <StatusBadge status={status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
