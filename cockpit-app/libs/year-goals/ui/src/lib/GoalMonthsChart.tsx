import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { clockOffset, fitAxis, offsetAxis } from './axis';

interface MonthPoint {
  /** Short month name for the axis. */
  label: string;
  /** Null: no record for the month, which is not the same as 0. */
  amount: number | null;
}

interface GoalMonthsChartProps {
  points: MonthPoint[];
  /** Index in `points` of the best month. */
  bestIndex?: number;
  color: string;
  /** Fit the axis to the values (an average) instead of starting it at zero. */
  fit?: boolean;
  /**
   * The target of an average time of day, in minutes since midnight. Bars then
   * show how far each month is from it on the clock face: later up, earlier down.
   */
  clockTarget?: number;
  /** How a value is written in the labels; the plain number by default. */
  format?: (value: number) => string;
}

/**
 * Bars of a goal's months. A month without a record shows "–" above an empty
 * slot; a month recorded as zero shows "0". The best month is darker and starred.
 */
export function GoalMonthsChart({
  points,
  bestIndex,
  color,
  fit = false,
  clockTarget,
  format = String,
}: GoalMonthsChartProps) {
  const isClock = clockTarget !== undefined;
  const plotted = (amount: number) =>
    isClock ? clockOffset(amount, clockTarget) : amount;
  const recorded = points.flatMap((p) =>
    p.amount === null ? [] : [plotted(p.amount)],
  );
  const [low, high] = isClock ? offsetAxis(recorded) : fitAxis(recorded);
  const emptyValue = fit && !isClock ? low : 0;
  const data = points.map((p, i) => ({
    ...p,
    // recharts skips null bars; the label still needs a position, so draw an empty bar.
    value: p.amount === null ? emptyValue : plotted(p.amount),
    best: i === bestIndex,
    text:
      p.amount === null
        ? '–'
        : `${i === bestIndex ? '★ ' : ''}${format(p.amount)}`,
  }));
  return (
    <>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={data}
          margin={{ top: 20, right: 4, left: 4, bottom: 0 }}
        >
          <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} />
          <YAxis
            hide
            domain={
              fit || isClock
                ? [low, high]
                : [0, (max: number) => Math.max(max, 1)]
            }
          />
          {isClock && <ReferenceLine y={0} stroke="currentColor" />}
          <Bar
            dataKey="value"
            minPointSize={3}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          >
            {data.map((d) => (
              <Cell
                key={d.label}
                fill={color}
                fillOpacity={d.best ? 1 : d.amount === null ? 0.25 : 0.6}
                stroke={d.best ? 'currentColor' : 'none'}
                strokeWidth={d.best ? 2 : 0}
              />
            ))}
            <LabelList dataKey="text" position="top" fontSize={11} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {isClock && (
        <p className="text-muted-foreground text-center text-xs">
          The line is the target, {format(clockTarget)}. Later times go up,
          earlier ones down.
        </p>
      )}
    </>
  );
}
