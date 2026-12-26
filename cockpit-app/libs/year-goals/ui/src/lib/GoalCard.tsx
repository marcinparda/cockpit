import { Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LINK_TAP } from './touch';
import { ProgressRing } from './ProgressRing';

interface GoalCardProps {
  name: string;
  total: number;
  target: number;
  unit?: string | null;
  achieved: boolean;
  /** The ring's colour: any CSS colour. */
  color: string;
  /** Whether the current month has something to take back. */
  canUndo: boolean;
  /** Where the name leads: the goal's history. No link when left out. */
  detailTo?: string;
  onPlusOne: () => void;
  onUndo: () => void;
}

/** One goal of the Year page: ring with the number, name, status line and +1. */
export function GoalCard({
  name,
  total,
  target,
  unit,
  achieved,
  color,
  canUndo,
  detailTo,
  onPlusOne,
  onUndo,
}: GoalCardProps) {
  const left = Math.max(0, target - total);
  return (
    <article
      aria-label={name}
      className="bg-muted/40 flex flex-col gap-2 rounded-2xl p-3"
    >
      <ProgressRing
        fraction={total / target}
        color={color}
        label={`${total} of ${target}`}
      >
        <span className="text-3xl leading-none font-bold">{total}</span>
        <span className="text-muted-foreground text-sm">of {target}</span>
      </ProgressRing>
      <h3 className="text-center font-semibold">
        {detailTo ? (
          <Link to={detailTo} className={`${LINK_TAP} hover:underline`}>
            {name}
          </Link>
        ) : (
          name
        )}
      </h3>
      <p
        className={
          achieved
            ? 'text-center text-sm font-medium text-green-700 dark:text-green-400'
            : 'text-muted-foreground text-center text-sm'
        }
      >
        {achieved ? 'Achieved' : `${left}${unit ? ` ${unit}` : ''} to go`}
      </p>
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
    </article>
  );
}
