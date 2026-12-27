import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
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
    <>
      <TableTab />
      <PaperSheet title="Game over">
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
        <WoodButton className="min-h-14 text-xl" onClick={onNewGame}>
          New game
        </WoodButton>
      </PaperSheet>
    </>
  );
}
