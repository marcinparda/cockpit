import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';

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
}

/**
 * Bars of a goal's months. A month without a record shows "–" above an empty
 * slot; a month recorded as zero shows "0". The best month is darker and starred.
 */
export function GoalMonthsChart({
  points,
  bestIndex,
  color,
}: GoalMonthsChartProps) {
  const data = points.map((p, i) => ({
    ...p,
    // recharts skips null bars; the label still needs a position, so draw a 0-high bar.
    value: p.amount ?? 0,
    best: i === bestIndex,
  }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 20, right: 4, left: 4, bottom: 0 }}>
        <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} />
        <YAxis hide domain={[0, (max: number) => Math.max(max, 1)]} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((d) => (
            <Cell
              key={d.label}
              fill={color}
              fillOpacity={d.best ? 1 : 0.6}
              stroke={d.best ? 'currentColor' : 'none'}
              strokeWidth={d.best ? 2 : 0}
            />
          ))}
          <LabelList
            dataKey="value"
            position="top"
            fontSize={11}
            content={(props) => {
              const { x, y, width, index } = props as {
                x: number;
                y: number;
                width: number;
                index: number;
              };
              const d = data[index];
              return (
                <text
                  x={x + width / 2}
                  y={y - 4}
                  textAnchor="middle"
                  fontSize={11}
                  fill="currentColor"
                  opacity={d.amount === null ? 0.5 : 1}
                >
                  {d.amount === null ? '–' : `${d.best ? '★ ' : ''}${d.amount}`}
                </text>
              );
            }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
