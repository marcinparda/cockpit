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

const MINUTES_PER_DAY = 1440;

/**
 * Minutes from the target to a time of day the short way round the clock face,
 * as the API compares them: 23:50 is -10 (earlier) for a target of 0:00.
 */
export function clockOffset(value: number, target: number): number {
  const half = MINUTES_PER_DAY / 2;
  return ((value - target + half + MINUTES_PER_DAY) % MINUTES_PER_DAY) - half;
}

/** The value axis of offsets from a target: it fits them, always shows the target (0) and leaves room for labels. */
export function offsetAxis(offsets: number[]): [number, number] {
  const low = Math.min(0, ...offsets);
  const high = Math.max(0, ...offsets);
  const room = (high - low || 1) * 0.25;
  return [low - room, high + room];
}
