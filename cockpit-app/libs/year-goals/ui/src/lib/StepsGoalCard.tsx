import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NoProgressMark } from './NoProgressMark';
import { ProgressPop } from './ProgressPop';
import { LINK_TAP } from './touch';

interface StepsGoalCardProps {
  name: string;
  done: number;
  total: number;
  achieved: boolean;
  /** The accent colour: any CSS colour. */
  color: string;
  detailTo?: string;
  /** A 💀 for a goal without any progress. */
  noProgress?: boolean;
  /** A goal of a past year that was neither achieved nor dropped. */
  notAchieved?: boolean;
  /** Ticks the only step off, or unticks it. Given for a goal with one step only. */
  onToggle?: () => void;
}

/**
 * A goal made of steps on the Year page: "1 of 4". A goal with one step reads
 * done or not done and is ticked off on the card.
 */
export function StepsGoalCard({
  name,
  done,
  total,
  achieved,
  color,
  detailTo,
  noProgress = false,
  notAchieved = false,
  onToggle,
}: StepsGoalCardProps) {
  const single = total === 1;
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
      <p className="text-center text-3xl leading-none font-bold">
        <ProgressPop value={done}>
          {single ? (achieved ? 'Done' : 'Not done') : `${done} of ${total}`}
        </ProgressPop>
      </p>
      <p
        className={
          achieved
            ? 'text-center text-sm font-medium text-green-700 dark:text-green-400'
            : 'text-muted-foreground text-center text-sm'
        }
      >
        {achieved ? 'Achieved' : notAchieved ? 'Not achieved' : 'Steps'}
      </p>
      {single && onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={achieved}
          aria-label={`${achieved ? 'Untick' : 'Tick off'} ${name}`}
          className="bg-background hover:bg-accent focus-visible:ring-ring flex h-11 items-center justify-center gap-1 rounded-lg border font-medium focus-visible:ring-2 focus-visible:outline-none"
        >
          <Check className="size-4" aria-hidden="true" />
          {achieved ? 'Done' : 'Tick off'}
        </button>
      )}
    </article>
  );
}
