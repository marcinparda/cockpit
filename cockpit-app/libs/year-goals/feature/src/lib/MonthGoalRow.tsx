import { Button, Input } from '@cockpit-app/shared-react-ui';
import type { YearGoal } from '@cockpit-app/year-goals-data-access';
import { ProgressPop, tidyNumber } from '@cockpit-app/year-goals-ui';
import { amountInMonth, parseValue, targetText } from './goals';
import { takesPlusOne } from './goalTypes';
import type { Draft } from './useMonthDrafts';

/** Phone tap targets: 44px below `md`, the usual size from `md` up. */
const TAP = 'size-11 md:size-9';
const FIELD = 'h-11 md:h-9';

interface MonthGoalRowProps {
  goal: YearGoal;
  month: number;
  draft: Draft;
  problem: string | undefined;
  onChange: (patch: Partial<Draft>) => void;
  onStep: (by: 1 | -1) => void;
}

/** One goal's amount and note for the month shown. */
export function MonthGoalRow({
  goal,
  month,
  draft,
  problem,
  onChange,
  onStep,
}: MonthGoalRowProps) {
  return (
    <section
      aria-label={goal.name}
      className="flex flex-col gap-2 rounded-lg border p-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{goal.name}</h2>
        <p className="text-muted-foreground text-sm">
          <ProgressPop
            value={
              goal.type === 'counter'
                ? (goal.total ?? 0)
                : amountInMonth(goal, month)
            }
          >
            {goal.type === 'counter'
              ? `${tidyNumber(goal.total ?? 0)} of ${targetText(goal)}`
              : targetText(goal)}
          </ProgressPop>
        </p>
      </div>
      <div className="flex items-center gap-2">
        {takesPlusOne(goal.type) && (
          <Button
            type="button"
            variant="outline"
            className={TAP}
            aria-label={`Lower ${goal.name}`}
            disabled={(parseValue(draft.amount, 'number') ?? 0) <= 0}
            onClick={() => onStep(-1)}
          >
            −
          </Button>
        )}
        <Input
          className={FIELD}
          inputMode={
            goal.type === 'average' && goal.format !== 'number'
              ? 'text'
              : 'decimal'
          }
          aria-label={`${goal.type === 'average' ? 'Value' : 'Amount'} ${goal.name}`}
          aria-invalid={problem !== undefined}
          placeholder={placeholderOf(goal)}
          value={draft.amount}
          onChange={(e) => onChange({ amount: e.target.value })}
        />
        {takesPlusOne(goal.type) && (
          <Button
            type="button"
            variant="outline"
            className={TAP}
            aria-label={`Raise ${goal.name}`}
            onClick={() => onStep(1)}
          >
            +
          </Button>
        )}
      </div>
      {problem !== undefined && (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      )}
      <Input
        className={FIELD}
        aria-label={`Note ${goal.name}`}
        placeholder="Note (optional)"
        maxLength={500}
        value={draft.note}
        onChange={(e) => onChange({ note: e.target.value })}
      />
    </section>
  );
}

function placeholderOf(goal: YearGoal): string {
  if (goal.type !== 'average') return '0';
  if (goal.format === 'duration') return '1h 30m';
  return goal.format === 'time' ? '8:30' : '0';
}
