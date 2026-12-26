import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { DEFAULT_SWATCH_COLOR } from './colors';

interface ChartEntry {
  date: string;
  value: number | null;
  avg: number | null;
}

interface ValueLineChartProps {
  data: ChartEntry[];
  targetValue?: number;
  color?: string;
}

/** Y range that fits the values (and the target), with a little air around them. */
function fitDomain(
  data: ChartEntry[],
  targetValue: number | undefined,
): [number, number] {
  const numbers = data
    .map((entry) => entry.value)
    .filter((value): value is number => value !== null);
  if (targetValue !== undefined) numbers.push(targetValue);
  if (numbers.length === 0) return [0, 1];
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const pad =
    max === min ? Math.max(Math.abs(max) * 0.05, 1) : (max - min) * 0.1;
  return [min - pad, max + pad];
}

const roundTick = (value: number) => String(Math.round(value * 10) / 10);

export function ValueLineChart({
  data,
  targetValue,
  color = DEFAULT_SWATCH_COLOR,
}: ValueLineChartProps) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <ComposedChart
        data={data}
        margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
      >
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
        <YAxis
          tick={{ fontSize: 10 }}
          domain={fitDomain(data, targetValue)}
          tickFormatter={roundTick}
          allowDecimals
        />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 10 }} />
        <Line
          type="monotone"
          dataKey="value"
          name="Value"
          stroke={color}
          strokeWidth={2}
          dot={{ r: 3, fill: color }}
          activeDot={{ r: 5 }}
          connectNulls
        />
        <Line
          type="monotone"
          dataKey="avg"
          name="Average of 7 entries"
          legendType="plainline"
          stroke={color}
          strokeOpacity={0.45}
          strokeWidth={1}
          dot={false}
        />
        {targetValue !== undefined && (
          <ReferenceLine
            y={targetValue}
            stroke="#ef4444"
            strokeDasharray="4 4"
            label={{
              value: `Target: ${targetValue}`,
              fontSize: 10,
              position: 'insideBottomLeft',
            }}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
