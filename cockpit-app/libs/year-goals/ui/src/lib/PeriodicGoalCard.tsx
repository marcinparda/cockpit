import { Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NoProgressMark } from './NoProgressMark';
import { ProgressPop } from './ProgressPop';
import { LINK_TAP } from './touch';

interface PeriodicGoalCardProps {
  name: string;
  /** The current month's value, as it is read ("50m"); null when nothing is recorded yet. */
  value: string | null;
  /** The target in words, such as "at most 1h". */
  target: string;
  /** This month's amount as a number; the value pops when it goes up. */
  progress?: number;
  successful: number;
  /** The months the goal spans, which "successful" is counted against. */
  monthsTotal: number;
  /** The accent colour: any CSS colour. */
  color: string;
  detailTo?: string;
  /** A 💀 for a goal without any progress. */
  noProgress?: boolean;
  /** +1 and its undo, for a monthly goal; left out for an average. */
  onPlusOne?: () => void;
  onUndo?: () => void;
  canUndo?: boolean;
}

/**
 * A monthly goal or an average on the Year page: this month's value next to the
 * target, and how many months succeeded. Never "achieved" as a whole.
 */
export function PeriodicGoalCard({
  name,
  value,
  target,
  progress = 0,
  successful,
  monthsTotal,
  color,
  detailTo,
  noProgress = false,
  onPlusOne,
  onUndo,
  canUndo = false,
}: PeriodicGoalCardProps) {
  return (
    <article
      aria-label={name}
      className="bg-muted/40 flex flex-col gap-2 rounded-2xl border-t-4 p-3"
      style={{ borderTopColor: color }}
    >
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
      <p className="text-center">
        <ProgressPop value={progress}>
          <span
            className="text-3xl leading-none font-bold"
            aria-label={`This month: ${value ?? 'no record'}`}
          >
            {value ?? '–'}
          </span>
        </ProgressPop>
        <span className="text-muted-foreground block text-sm">
          this month, target {target}
        </span>
      </p>
      <p className="text-muted-foreground text-center text-sm">
        <ProgressPop value={successful}>
          {successful} of {monthsTotal} months
        </ProgressPop>
      </p>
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
