export interface TimerPlayer {
  name: string;
  color: string;
}

export interface TimerSetup {
  players: TimerPlayer[];
  /** Index into `players` of the one who starts. */
  starting: number;
  limitMs: number | null;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export const COLORS = [
  '#e11d48',
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#9333ea',
  '#0891b2',
  '#db2777',
  '#65a30d',
];

export function defaultName(index: number): string {
  return `Player ${index + 1}`;
}

export function defaultPlayers(count: number): TimerPlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    name: defaultName(i),
    color: COLORS[i % COLORS.length],
  }));
}

export function formatTime(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const s = String(seconds % 60).padStart(2, '0');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}:${s}`;
  const m = String(minutes % 60).padStart(2, '0');
  return `${Math.floor(minutes / 60)}:${m}:${s}`;
}
