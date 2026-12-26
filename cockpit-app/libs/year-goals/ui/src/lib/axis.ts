/**
 * The value axis of a chart of an average: it fits the values, so that small
 * changes are visible (the bars don't start at zero). A chart of amounts keeps
 * starting at zero. The lowest value keeps a short bar and the highest some room.
 */
export function fitAxis(values: number[]): [number, number] {
  if (values.length === 0) return [0, 1];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || Math.max(Math.abs(high) * 0.1, 1);
  return [Math.max(0, low - span), high + span * 0.25];
}
