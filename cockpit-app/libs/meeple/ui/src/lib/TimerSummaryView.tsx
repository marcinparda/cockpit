import { Button } from '@cockpit-app/shared-react-ui';
import { formatTime, type TimerPlayer } from './timerShared';

export interface TimerSummaryRow extends TimerPlayer {
  totalMs: number;
  averageMs: number;
}

interface TimerSummaryViewProps {
  rows: TimerSummaryRow[];
  onNewGame: () => void;
}

/** Each player's total time and average turn. */
export function TimerSummaryView({ rows, onNewGame }: TimerSummaryViewProps) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">Game over</h1>
      <table className="w-full text-left">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Total time</th>
            <th scope="col">Average turn</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {rows.map((row, i) => (
            <tr key={i}>
              <th scope="row" className="font-sans font-medium">
                <span
                  aria-hidden
                  className="mr-2 inline-block size-3 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
                {row.name}
              </th>
              <td>{formatTime(row.totalMs)}</td>
              <td>{formatTime(row.averageMs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button size="lg" onClick={onNewGame}>
        New game
      </Button>
    </div>
  );
}
