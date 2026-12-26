import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Input, LoadingFallback } from '@cockpit-app/shared-react-ui';
import {
  useYearGoalMutations,
  useYearGoals,
  type YearGoal,
} from '@cockpit-app/year-goals-data-access';
import { EmptyState } from '@cockpit-app/year-goals-ui';
import {
  MONTH_NAMES,
  amountTextInMonth,
  noteInMonth,
  parseAmount,
  progressMonth,
} from './goals';

/** Phone tap targets: 44px below `md`, the usual size from `md` up. */
const TAP = 'size-11 md:size-9';
const FIELD = 'h-11 md:h-9';

interface Draft {
  amount: string;
  note: string;
}

export function MonthPage() {
  const today = new Date();
  const year = today.getFullYear();
  const currentMonth = progressMonth(year, today);
  const { data: goals = [], isLoading } = useYearGoals(year);
  const { setMonth } = useYearGoalMutations();

  const [month, setMonthNumber] = useState(currentMonth);
  // What the User typed and didn't save yet, by goal. Kept when saving fails.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [failed, setFailed] = useState(false);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());

  if (isLoading) return <LoadingFallback />;

  const draftOf = (goal: YearGoal): Draft =>
    drafts[goal.id] ?? {
      amount: amountTextInMonth(goal, month),
      note: noteInMonth(goal, month),
    };

  const change = (goal: YearGoal, patch: Partial<Draft>) => {
    setDrafts((current) => ({
      ...current,
      [goal.id]: { ...draftOf(goal), ...patch },
    }));
    setFailed(false);
  };

  const step = (goal: YearGoal, by: 1 | -1) => {
    const value = parseAmount(draftOf(goal).amount) ?? 0;
    const next = Math.max(0, value + by);
    change(goal, { amount: next === 0 ? '' : String(next) });
  };

  const goTo = (target: number) => {
    setMonthNumber(target);
    setDrafts({});
    setInvalid(new Set());
    setFailed(false);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const entries = Object.entries(drafts);
    const bad = new Set(
      entries
        .filter(([, d]) => parseAmount(d.amount) === undefined)
        .map(([id]) => id),
    );
    setInvalid(bad);
    if (bad.size > 0) return;

    const results = await Promise.allSettled(
      entries.map(([id, d]) =>
        setMonth.mutateAsync({
          id,
          month,
          amount: parseAmount(d.amount) ?? null,
          note: d.note.trim() || null,
        }),
      ),
    );
    const saved = new Set(
      entries
        .filter((_, i) => results[i].status === 'fulfilled')
        .map(([id]) => id),
    );
    setDrafts((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([id]) => !saved.has(id)),
      ),
    );
    setFailed(saved.size < entries.length);
  };

  const dirty = Object.keys(drafts).length > 0;

  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Month</h1>
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            className={TAP}
            aria-label="Previous month"
            disabled={month <= 1}
            onClick={() => goTo(month - 1)}
          >
            ‹
          </Button>
          <p className="text-lg font-semibold" aria-live="polite">
            {MONTH_NAMES[month - 1]} {year}
          </p>
          <Button
            type="button"
            variant="outline"
            className={TAP}
            aria-label="Next month"
            disabled={month >= currentMonth}
            onClick={() => goTo(month + 1)}
          >
            ›
          </Button>
        </div>
      </header>
      {goals.length === 0 ? (
        <EmptyState
          title="Nothing to fill in"
          description="Once the year has goals, you can record a whole month here."
          action={
            <Link to="/plan" className="text-sm underline">
              Plan the year
            </Link>
          }
        />
      ) : (
        <form onSubmit={save} className="flex flex-col gap-3" noValidate>
          {goals.map((goal) => {
            const draft = draftOf(goal);
            return (
              <section
                key={goal.id}
                aria-label={goal.name}
                className="flex flex-col gap-2 rounded-lg border p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-semibold">{goal.name}</h2>
                  <p className="text-muted-foreground text-sm">
                    {goal.total} of {goal.target}
                    {goal.unit ? ` ${goal.unit}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className={TAP}
                    aria-label={`Lower ${goal.name}`}
                    disabled={(parseAmount(draft.amount) ?? 0) <= 0}
                    onClick={() => step(goal, -1)}
                  >
                    −
                  </Button>
                  <Input
                    className={FIELD}
                    inputMode="decimal"
                    aria-label={`Amount ${goal.name}`}
                    aria-invalid={invalid.has(goal.id)}
                    placeholder="0"
                    value={draft.amount}
                    onChange={(e) => change(goal, { amount: e.target.value })}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className={TAP}
                    aria-label={`Raise ${goal.name}`}
                    onClick={() => step(goal, 1)}
                  >
                    +
                  </Button>
                </div>
                {invalid.has(goal.id) && (
                  <p role="alert" className="text-destructive text-sm">
                    Amount must be a number, 0 or more
                  </p>
                )}
                <Input
                  className={FIELD}
                  aria-label={`Note ${goal.name}`}
                  placeholder="Note (optional)"
                  maxLength={500}
                  value={draft.note}
                  onChange={(e) => change(goal, { note: e.target.value })}
                />
              </section>
            );
          })}
          {failed && (
            <p role="alert" className="text-destructive text-sm">
              Not saved. Your changes are still here, try again.
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={!dirty || setMonth.isPending}
          >
            Save {MONTH_NAMES[month - 1]}
          </Button>
        </form>
      )}
    </div>
  );
}

function amountInDraft(draft: Draft): number {
  return parseAmount(draft.amount) ?? 0;
}
