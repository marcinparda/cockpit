import * as React from 'react';
import { Check, Snowflake, X } from 'lucide-react';

import { cn } from '@cockpit-app/shared-utils';
import { Button } from '../Button/Button';

export type LogRowValue = 'done' | 'notDone' | 'unset';

export interface LogRowProps {
  /** Icon element rendered inside the colour badge. */
  icon: React.ReactNode;
  /** Badge background colour (any CSS colour). */
  color?: string;
  title: string;
  /** Optional content under the title (e.g. progress `3/8`). */
  subtitle?: React.ReactNode;
  /** Optional trailing content next to the title (e.g. streak badge). */
  badge?: React.ReactNode;
  /** Three-state value: done / not done / unset. */
  value: LogRowValue;
  onSelectDone: () => void;
  onSelectNotDone: () => void;
  onRowClick: () => void;
  /** Frozen rows show in ice blue and cannot be logged: both buttons are disabled. */
  frozen?: boolean;
  className?: string;
}

/**
 * Presentational row with an icon badge, title and ✗/✓ toggle buttons.
 * Holds no business logic, data fetching or routing — callers decide what
 * the callbacks do.
 */
export function LogRow({
  icon,
  color = '#6b7280',
  title,
  subtitle,
  badge,
  value,
  onSelectDone,
  onSelectNotDone,
  onRowClick,
  frozen = false,
  className,
}: LogRowProps) {
  return (
    <div
      data-testid="log-row"
      data-value={value}
      data-frozen={frozen || undefined}
      className={cn(
        'flex items-center gap-3 rounded-xl border p-2 transition-colors',
        frozen &&
          'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-900/20 dark:text-sky-100',
        !frozen && value === 'done' && 'bg-green-50 dark:bg-green-900/20',
        !frozen && value === 'notDone' && 'bg-muted/60',
        className,
      )}
    >
      <button
        type="button"
        onClick={onRowClick}
        className="focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-[3px]"
      >
        <span
          className={cn(
            'relative flex size-10 shrink-0 items-center justify-center rounded-full text-white',
            frozen && 'opacity-60',
          )}
          style={{ backgroundColor: color }}
        >
          {icon}
          {frozen && (
            <Snowflake
              data-testid="frozen-icon"
              aria-label="Frozen"
              className="absolute -right-1 -bottom-1 size-4 rounded-full bg-sky-50 p-0.5 text-sky-600 dark:bg-sky-950 dark:text-sky-400"
            />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-sm font-medium',
              value === 'notDone' && 'text-muted-foreground line-through',
            )}
            title={title}
          >
            {title}
          </span>
          {subtitle != null && (
            <span
              className={cn(
                'block text-xs',
                frozen
                  ? 'text-sky-700 dark:text-sky-300'
                  : 'text-muted-foreground',
              )}
            >
              {subtitle}
            </span>
          )}
        </span>
        {badge}
      </button>
      <div className="flex shrink-0 gap-1">
        <Button
          type="button"
          size="icon"
          variant={value === 'notDone' ? 'destructive' : 'outline'}
          aria-label={`Mark ${title} not done`}
          aria-pressed={value === 'notDone'}
          disabled={frozen}
          onClick={onSelectNotDone}
        >
          <X aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant={value === 'done' ? 'default' : 'outline'}
          className={
            value === 'done'
              ? 'bg-green-600 text-white hover:bg-green-600/90'
              : undefined
          }
          aria-label={`Mark ${title} done`}
          aria-pressed={value === 'done'}
          disabled={frozen}
          onClick={onSelectDone}
        >
          <Check aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
