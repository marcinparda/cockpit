import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import {
  useCreateFreeze,
  useDeleteFreeze,
  useEntriesByRange,
  useFreezes,
  useHabits,
  useUpdateFreeze,
  type Habit,
  type StreakFreeze,
} from '@cockpit-app/habits-data-access';
import { addDays, HabitCheckboxRow } from '@cockpit-app/habits-ui';
import { Button, Input, Textarea } from '@cockpit-app/shared-react-ui';
import { dayCount, formatFreezeRange } from './freezes';
import { WithToday } from './WithToday';

type Step = 'dates' | 'habits' | 'reason' | 'warning';

const STEP_NUMBER: Record<Step, number> = {
  dates: 1,
  habits: 2,
  reason: 3,
  warning: 3,
};

function dateError(start: string, end: string): string | null {
  if (!start || !end) return 'Pick a start and an end day.';
  if (end < start) return "The end can't be before the start.";
  return null;
}

interface WizardFormProps {
  freeze: StreakFreeze | null;
  habits: Habit[];
  today: string;
}

function WizardForm({ freeze, habits, today }: WizardFormProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('dates');
  const [start, setStart] = useState(freeze?.start_date ?? today);
  const [end, setEnd] = useState(freeze?.end_date ?? today);
  // Active Habits are selected by default; a freeze being edited starts with its own.
  const selectable = habits.filter(
    (h) => !h.is_archived || freeze?.habit_ids.includes(h.id),
  );
  const [habitIds, setHabitIds] = useState<string[]>(
    freeze
      ? freeze.habit_ids
      : habits.filter((h) => !h.is_archived).map((h) => h.id),
  );
  const [reason, setReason] = useState(freeze?.reason ?? '');

  const createFreeze = useCreateFreeze();
  const updateFreeze = useUpdateFreeze();
  const deleteFreeze = useDeleteFreeze();
  const saving = createFreeze.isPending || updateFreeze.isPending;
  const failure =
    createFreeze.error ?? updateFreeze.error ?? deleteFreeze.error;

  const rangeError = dateError(start, end);
  const habitsError = habitIds.length === 0 ? 'Pick at least one Habit.' : null;
  const days = dayCount(start, end);

  // Saving deletes every Entry of the chosen Habits on these days; ask first.
  const entriesQuery = useEntriesByRange(start, end, !rangeError);
  const removed = (entriesQuery.data ?? [])
    .filter((e) => habitIds.includes(e.habit_id))
    .sort(
      (a, b) =>
        a.logged_at.localeCompare(b.logged_at) ||
        a.habit_id.localeCompare(b.habit_id),
    );
  const habitName = (id: string) =>
    habits.find((h) => h.id === id)?.name ?? 'Habit';

  const quickPicks: { label: string; from: string; to: string }[] = [
    { label: 'Today only', from: today, to: today },
    { label: 'Yesterday', from: addDays(today, -1), to: addDays(today, -1) },
    { label: 'Next 7 days', from: today, to: addDays(today, 6) },
    { label: 'Next 30 days', from: today, to: addDays(today, 29) },
  ];

  const input = {
    start_date: start,
    end_date: end,
    habit_ids: habitIds,
    reason: reason.trim() || null,
  };
  const close = () => void navigate('/settings/freezes');

  function save() {
    const options = { onSuccess: close };
    if (freeze) updateFreeze.mutate({ id: freeze.id, ...input }, options);
    else createFreeze.mutate(input, options);
  }

  function onSave() {
    if (removed.length > 0) setStep('warning');
    else save();
  }

  function toggleHabit(id: string, checked: boolean) {
    setHabitIds((ids) =>
      checked ? [...ids, id] : ids.filter((x) => x !== id),
    );
  }

  const back = () =>
    setStep(
      step === 'habits' ? 'dates' : step === 'warning' ? 'reason' : 'habits',
    );

  return (
    <div
      role="dialog"
      aria-label={freeze ? 'Edit freeze' : 'New freeze'}
      className="bg-background fixed inset-0 z-50 flex flex-col overflow-auto"
    >
      <header className="flex items-center justify-between border-b px-4 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={step === 'dates' ? 'Close' : 'Previous step'}
          onClick={step === 'dates' ? close : back}
        >
          {step === 'dates' ? <X size={18} /> : <ArrowLeft size={18} />}
        </Button>
        <h1 className="font-semibold">
          {freeze ? 'Edit freeze' : 'New freeze'}
        </h1>
        <span className="text-muted-foreground text-sm">
          Step {STEP_NUMBER[step]} of 3
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
        {step === 'dates' && (
          <>
            <h2 className="text-lg font-semibold">Dates</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-sm">
                From
                <Input
                  type="date"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                To
                <Input
                  type="date"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {quickPicks.map((pick) => (
                <Button
                  key={pick.label}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStart(pick.from);
                    setEnd(pick.to);
                  }}
                >
                  {pick.label}
                </Button>
              ))}
            </div>
            {rangeError ? (
              <p role="alert" className="text-destructive text-sm">
                {rangeError}
              </p>
            ) : (
              <p className="text-muted-foreground text-sm">
                {days} {days === 1 ? 'day' : 'days'}
              </p>
            )}
            <Button
              type="button"
              disabled={!!rangeError}
              onClick={() => setStep('habits')}
            >
              Next
            </Button>
          </>
        )}

        {step === 'habits' && (
          <>
            <h2 className="text-lg font-semibold">Habits</h2>
            <div className="flex gap-3 text-sm">
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() =>
                  setHabitIds(
                    selectable.filter((h) => !h.is_archived).map((h) => h.id),
                  )
                }
              >
                All
              </Button>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => setHabitIds([])}
              >
                None
              </Button>
            </div>
            <div className="flex flex-col gap-2">
              {selectable.map((h) => (
                <HabitCheckboxRow
                  key={h.id}
                  habit={h}
                  checked={habitIds.includes(h.id)}
                  onCheckedChange={(checked) => toggleHabit(h.id, checked)}
                />
              ))}
            </div>
            {habitsError && (
              <p role="alert" className="text-destructive text-sm">
                {habitsError}
              </p>
            )}
            <Button
              type="button"
              disabled={!!habitsError}
              onClick={() => setStep('reason')}
            >
              Next
            </Button>
          </>
        )}

        {step === 'reason' && (
          <>
            <h2 className="text-lg font-semibold">Reason</h2>
            <label className="flex flex-col gap-1 text-sm">
              Reason (optional)
              <Textarea
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Holiday, illness…"
              />
            </label>
            <dl className="bg-muted/40 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg p-3 text-sm">
              <dt className="text-muted-foreground">Dates</dt>
              <dd>
                {formatFreezeRange(start, end)} ({days}{' '}
                {days === 1 ? 'day' : 'days'})
              </dd>
              <dt className="text-muted-foreground">Habits</dt>
              <dd>{habitIds.map(habitName).join(', ')}</dd>
            </dl>
            {failure && (
              <p role="alert" className="text-destructive text-sm">
                Couldn&apos;t save the freeze: {failure.message}
              </p>
            )}
            <Button
              type="button"
              disabled={
                saving ||
                !!rangeError ||
                !!habitsError ||
                entriesQuery.isLoading
              }
              onClick={onSave}
            >
              Save
            </Button>
            {freeze && (
              <Button
                type="button"
                variant="destructive"
                disabled={deleteFreeze.isPending}
                onClick={() =>
                  deleteFreeze.mutate(freeze.id, { onSuccess: close })
                }
              >
                Delete freeze
              </Button>
            )}
          </>
        )}

        {step === 'warning' && (
          <>
            <h2 className="text-lg font-semibold">
              {removed.length} {removed.length === 1 ? 'Entry' : 'Entries'} will
              be removed
            </h2>
            <p className="text-muted-foreground text-sm">
              Frozen days can&apos;t have Entries. These Entries are deleted
              when you save, and they don&apos;t come back if you later shrink
              or delete the freeze.
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {removed.map((e) => (
                <li key={e.id} data-testid="removed-entry">
                  {habitName(e.habit_id)} ·{' '}
                  {formatFreezeRange(e.logged_at, e.logged_at)}
                </li>
              ))}
            </ul>
            {failure && (
              <p role="alert" className="text-destructive text-sm">
                Couldn&apos;t save the freeze: {failure.message}
              </p>
            )}
            <Button
              type="button"
              variant="destructive"
              disabled={saving}
              onClick={save}
            >
              Remove Entries and save
            </Button>
            <Button type="button" variant="outline" onClick={back}>
              Back
            </Button>
          </>
        )}
      </main>
    </div>
  );
}

/** Route `/settings/freezes/new` and `/settings/freezes/:id`: the full-screen create/edit wizard. */
export function FreezeWizardPage() {
  const { id } = useParams<{ id: string }>();
  const { data: freezes, isLoading: freezesLoading } = useFreezes();
  const { data: habits, isLoading: habitsLoading } = useHabits();

  if (freezesLoading || habitsLoading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  const freeze = id ? (freezes ?? []).find((f) => f.id === id) : undefined;
  if (id && !freeze) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-muted-foreground">Freeze not found</p>
      </div>
    );
  }

  return (
    <WithToday>
      {(today) => (
        <WizardForm
          freeze={freeze ?? null}
          habits={habits ?? []}
          today={today}
        />
      )}
    </WithToday>
  );
}
