import { Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NoProgressMark } from './NoProgressMark';
import { LINK_TAP } from './touch';
import { ProgressPop } from './ProgressPop';
import { ProgressRing } from './ProgressRing';
import { tidyNumber } from './tidyNumber';

interface CardPace {
  /** Ahead of the plan when positive, behind when negative. */
  difference: number;
  /** What is enough a month to finish in time; only when behind. */
  neededPerMonth?: number | null;
}

/** Gentle wording for the Pace: it never relies on colour. */
function paceText(pace: CardPace, unit?: string | null): string {
  const suffix = unit ? ` ${unit}` : '';
  if (pace.difference > 0) {
    return `${tidyNumber(pace.difference)}${suffix} ahead of the plan`;
  }
  if (pace.difference === 0) return 'Right on the plan';
  const behind = `${tidyNumber(-pace.difference)}${suffix} behind the plan`;
  return pace.neededPerMonth
    ? `${behind}. ${tidyNumber(pace.neededPerMonth)}${suffix} a month is enough to finish in time`
    : behind;
}

interface GoalCardProps {
  name: string;
  total: number;
  target: number;
  unit?: string | null;
  achieved: boolean;
  /** The ring's colour: any CSS colour. */
  color: string;
  /** Where the name leads: the goal's history. No link when left out. */
  detailTo?: string;
  /** Where the goal stands against the plan; left out when achieved, dropped or not of this year. */
  pace?: CardPace | null;
  /** A 💀 for a goal without any progress. */
  noProgress?: boolean;
  /** A goal of a past year that was neither achieved nor dropped. */
  notAchieved?: boolean;
  /** +1 and its undo; left out for a year that hasn't begun. */
  onPlusOne?: () => void;
  onUndo?: () => void;
  /** Whether the current month has something to take back. */
  canUndo?: boolean;
}

/** One goal of the Year page: ring with the number, name, status line and +1. */
export function GoalCard({
  name,
  total,
  target,
  unit,
  achieved,
  color,
  detailTo,
  pace,
  noProgress = false,
  notAchieved = false,
  onPlusOne,
  onUndo,
  canUndo = false,
}: GoalCardProps) {
  const left = tidyNumber(Math.max(0, target - total));
  const shownTotal = tidyNumber(total);
  const shownTarget = tidyNumber(target);
  return (
    <article
      aria-label={name}
      className="bg-muted/40 flex flex-col gap-2 rounded-2xl p-3"
    >
      <ProgressRing
        fraction={total / target}
        color={color}
        label={`${shownTotal} of ${shownTarget}`}
      >
        <ProgressPop value={total}>
          <span className="text-3xl leading-none font-bold">{shownTotal}</span>
        </ProgressPop>
        <span className="text-muted-foreground text-sm">of {shownTarget}</span>
      </ProgressRing>
      <h3 className="text-center font-semibold">
        {detailTo ? (
          <Link to={detailTo} className={`${LINK_TAP} hover:underline`}>
            {name}
          </Link>
        ) : (
          name
        )}
        {noProgress && <NoProgressMark />}
      </h3>
      <p
        className={
          achieved
            ? 'text-center text-sm font-medium text-green-700 dark:text-green-400'
            : 'text-muted-foreground text-center text-sm'
        }
      >
        {achieved
          ? 'Achieved'
          : notAchieved
            ? 'Not achieved'
            : `${left}${unit ? ` ${unit}` : ''} to go`}
      </p>
      {pace && !achieved && !notAchieved && (
        <p className="text-muted-foreground text-center text-sm">
          {paceText(pace, unit)}
        </p>
      )}
      {onPlusOne && onUndo && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onPlusOne}
            aria-label={`+1 ${name}`}
            className="bg-background hover:bg-accent focus-visible:ring-ring flex h-11 flex-1 items-center justify-center gap-1 rounded-lg border font-medium focus-visible:ring-2 focus-visible:outline-none"
          >
            <Plus className="size-4" aria-hidden="true" />1
          </button>
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label={`Undo +1 ${name}`}
            className="bg-background hover:bg-accent focus-visible:ring-ring flex h-11 w-11 items-center justify-center rounded-lg border focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
          >
            <Minus className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </article>
  );
}
