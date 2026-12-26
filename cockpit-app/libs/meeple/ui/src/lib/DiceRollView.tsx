import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
import { DieFace, EventDieFace } from './DiceFaces';
import { EVENT_LABELS, sumOf, type DiceRoll } from './diceShared';

interface DiceRollViewProps {
  /** The roll shown large; null before the first roll. */
  current: DiceRoll | null;
  /** Newest first. */
  history: DiceRoll[];
  /** Times each sum came up: index 0 is a 2. */
  counts: number[];
  /** Shows the event die. */
  withEvent: boolean;
  fair: boolean;
  /** The dice are tumbling: taps do nothing. */
  rolling: boolean;
  onRoll: () => void;
  onNewGame: () => void;
}

interface ChartProps {
  counts: number[];
}

function Chart({ counts }: ChartProps) {
  const max = Math.max(1, ...counts);
  return (
    <ul aria-label="Count of every sum" className="flex items-end gap-1">
      {counts.map((count, i) => {
        const total = i + 2;
        return (
          <li
            key={total}
            aria-label={`Sum ${total}: ${count}`}
            className="flex flex-1 flex-col items-center gap-0.5 text-xs"
          >
            <span>{count}</span>
            <span
              aria-hidden
              className={`w-full rounded-t-sm ${total === 7 ? 'bg-[#6d2130]' : 'bg-[#8a5a2b]'}`}
              style={{ height: `${4 + (count / max) * 56}px` }}
            />
            <span className={total === 7 ? 'font-extrabold' : ''}>{total}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The roll: a big tap target showing the dice and their sum, the last rolls and a chart of the counts. */
export function DiceRollView({
  current,
  history,
  counts,
  withEvent,
  fair,
  rolling,
  onRoll,
  onNewGame,
}: DiceRollViewProps) {
  const sum = current ? sumOf(current) : null;
  return (
    <>
      <TableTab />
      <PaperSheet title="Dice">
        <button
          type="button"
          aria-label={rolling ? 'Rolling' : 'Roll the dice'}
          aria-disabled={rolling}
          onClick={() => {
            if (!rolling) onRoll();
          }}
          className={`flex min-h-56 flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-[#b7a98c] p-3 outline-none focus-visible:ring-4 focus-visible:ring-[#6d2130] ${rolling ? 'animate-pulse motion-reduce:animate-none' : ''}`}
        >
          {rolling ? (
            <span className="text-2xl font-bold">Rolling…</span>
          ) : current ? (
            <>
              <span className="flex items-center gap-3">
                <DieFace
                  value={current.yellow}
                  color="yellow"
                  className="size-20"
                />
                <DieFace value={current.red} color="red" className="size-20" />
                {withEvent && current.event && (
                  <EventDieFace face={current.event} className="size-20" />
                )}
              </span>
              <output
                aria-label="Sum"
                className={`font-serif text-7xl leading-none font-bold ${sum === 7 ? 'rounded-xl bg-[#6d2130] px-4 text-[#f6efdf]' : ''}`}
              >
                {sum}
                {sum === 7 && <span className="sr-only"> (seven)</span>}
              </output>
            </>
          ) : (
            <span className="text-2xl font-bold">Tap to roll</span>
          )}
        </button>
        <p className="-mt-2 text-center text-sm">
          {fair ? 'Fair dice' : 'Ordinary dice'}
        </p>

        <section aria-label="Last rolls">
          <h2 className="mb-1 font-bold">Last rolls</h2>
          {history.length === 0 ? (
            <p className="text-sm">No rolls yet.</p>
          ) : (
            <ol className="flex flex-wrap gap-1.5">
              {history.map((roll, i) => (
                <li
                  key={i}
                  className={`rounded-md border px-2 py-0.5 text-sm ${sumOf(roll) === 7 ? 'bg-[#6d2130] font-extrabold text-[#f6efdf]' : 'border-[#b7a98c]'}`}
                >
                  {roll.yellow}+{roll.red}={sumOf(roll)}
                  {roll.event &&
                    ` ${roll.event === 'ship' ? 'ship' : `${roll.event} gate`}`}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-label="Counts">
          <h2 className="mb-1 font-bold">Counts</h2>
          <Chart counts={counts} />
        </section>

        <WoodButton onClick={onNewGame}>New game</WoodButton>
      </PaperSheet>
    </>
  );
}
