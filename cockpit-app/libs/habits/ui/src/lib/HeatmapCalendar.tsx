import { useEffect, useRef } from 'react';
import { parseDateKey, toDateKey } from './utils/date';
import { Button } from '@cockpit-app/shared-react-ui';

export type HeatmapState = 'done' | 'notDone' | 'unlogged' | 'frozen';

interface HeatmapCalendarProps {
  /** Per-date state, keyed `YYYY-MM-DD` (local). Missing date = unlogged. */
  entries: Record<string, HeatmapState>;
  /** Today as `YYYY-MM-DD`; the grid ends with its week and later days stay empty. */
  today: string;
  color: string;
  weeks?: number;
  onCellClick?: (date: string, state: HeatmapState) => void;
}

const STATE_LABEL: Record<HeatmapState, string> = {
  done: 'done',
  notDone: 'not done',
  unlogged: 'unlogged',
  frozen: 'frozen',
};

/** Ice blue: a day frozen by a Streak freeze. */
export const FROZEN_COLOR = '#7dd3fc';

function buildCells(weeks: number, todayKey: string): Date[] {
  const cells: Date[] = [];
  const today = parseDateKey(todayKey);
  // Align to end of current week (Saturday)
  const endOfGrid = new Date(today);
  endOfGrid.setDate(today.getDate() - today.getDay() + 6);

  const totalDays = weeks * 7;
  const startDate = new Date(endOfGrid);
  startDate.setDate(endOfGrid.getDate() - totalDays + 1);

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    cells.push(d);
  }
  return cells;
}

/** First and last day (local `YYYY-MM-DD`) covered by the heatmap grid. */
export function heatmapRange(
  weeks: number,
  today: string,
): {
  startDate: string;
  endDate: string;
} {
  const cells = buildCells(weeks, today);
  return {
    startDate: toDateKey(cells[0]),
    endDate: toDateKey(cells[cells.length - 1]),
  };
}

function cellStyle(state: HeatmapState, color: string): React.CSSProperties {
  switch (state) {
    case 'done':
      return { backgroundColor: color };
    case 'notDone':
      // Solid red: distinct from habit color (done) and faint grey (unlogged)
      return { backgroundColor: '#ef4444' };
    case 'frozen':
      return { backgroundColor: FROZEN_COLOR };
    default:
      return {
        backgroundColor: 'var(--color-muted, #e5e7eb)',
        opacity: 0.4,
      };
  }
}

const LEGEND: { state: HeatmapState; label: string }[] = [
  { state: 'done', label: 'Done' },
  { state: 'notDone', label: 'Not done' },
  { state: 'frozen', label: 'Frozen' },
];

/** Same cell size for every period; long periods scroll horizontally. 13 weeks (3M) fit a 375px phone. */
const CELL_PX = 20;
const GAP_PX = 3;

export function HeatmapCalendar({
  entries,
  today: todayKey,
  color,
  weeks = 12,
  onCellClick,
}: HeatmapCalendarProps) {
  const cells = buildCells(weeks, todayKey);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Long ranges overflow: keep the most recent weeks (right edge) in view
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks]);

  return (
    <div className="flex flex-col gap-3">
      <div ref={scrollRef} className="overflow-x-auto">
        <div
          role="grid"
          aria-label="Habit completion heatmap"
          className="ml-auto w-max"
          style={{
            display: 'grid',
            gap: `${GAP_PX}px`,
            gridTemplateColumns: `repeat(${weeks}, ${CELL_PX}px)`,
            gridTemplateRows: `repeat(7, ${CELL_PX}px)`,
            gridAutoFlow: 'column',
          }}
        >
          {cells.map((date) => {
            const key = toDateKey(date);
            const state = entries[key] ?? 'unlogged';
            const future = key > todayKey;
            // Days later this week: keep the grid slot, show nothing
            if (future) return <div key={key} aria-hidden="true" />;
            return (
              <Button
                key={key}
                type="button"
                variant="ghost"
                role="gridcell"
                aria-label={`${key}: ${STATE_LABEL[state]}`}
                disabled={state === 'frozen'}
                onClick={() => onCellClick?.(key, state)}
                className="size-auto rounded-[3px] p-0 disabled:opacity-100"
                style={cellStyle(state, color)}
              />
            );
          })}
        </div>
      </div>
      <ul
        aria-label="Heatmap legend"
        className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs"
      >
        {LEGEND.map(({ state, label }) => (
          <li key={state} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-3 rounded-[3px]"
              style={cellStyle(state, color)}
            />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
