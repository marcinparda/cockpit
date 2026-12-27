import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
import { DieFace, EventDieFace } from './DiceFaces';
import { DiceStyleButton } from './DiceStyleButton';
import {
  DEFAULT_DIE_STYLE,
  sumOf,
  type DiceRoll,
  type DieStyle,
} from './diceShared';

// Its own chunk: the 3D code is downloaded only when this screen needs it.
const DiceTable3D = lazy(() => import('./dice3d/DiceTable3D'));

/** Catches the 3D code failing to load (offline with an evicted cache, a stale build) so the flat dice take over. */
class LoadBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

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
  /** The roll being thrown in 3D; null when none. With 3D, `current` keeps the last result until it stops. */
  incoming?: DiceRoll | null;
  /** Throw the dice in 3D; false draws them flat. */
  use3d?: boolean;
  style?: DieStyle;
  onStyleChange?: (style: DieStyle) => void;
  /** The 3D dice stopped. */
  onSettled?: () => void;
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
  incoming = null,
  use3d = false,
  style = DEFAULT_DIE_STYLE,
  onStyleChange,
  onSettled,
  onRoll,
  onNewGame,
}: DiceRollViewProps) {
  // The 3D table gave up (no WebGL after all, or its code did not load): the flat dice show.
  const [failed3d, setFailed3d] = useState(false);
  const flat = !use3d || failed3d;
  const giveUp3d = () => {
    setFailed3d(true);
    onSettled?.();
  };
  const table = incoming ?? current;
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
          {!flat ? (
            <>
              <LoadBoundary onError={giveUp3d}>
                <Suspense
                  fallback={
                    <span className="text-2xl font-bold">Loading…</span>
                  }
                >
                  <DiceTable3D
                    roll={table}
                    style={style}
                    throwing={incoming !== null}
                    onSettled={() => onSettled?.()}
                    onUnavailable={giveUp3d}
                    className={`h-48 w-full ${table ? '' : 'hidden'}`}
                  />
                </Suspense>
              </LoadBoundary>
              {rolling ? (
                <span className="text-2xl font-bold">Rolling…</span>
              ) : current ? (
                <output
                  aria-label="Sum"
                  className={`font-serif text-7xl leading-none font-bold ${sum === 7 ? 'rounded-xl bg-[#6d2130] px-4 text-[#f6efdf]' : ''}`}
                >
                  {sum}
                  {sum === 7 && <span className="sr-only"> (seven)</span>}
                </output>
              ) : (
                <span className="text-2xl font-bold">Tap to roll</span>
              )}
              {current && !rolling && (
                <span className="sr-only">
                  Yellow die {current.yellow}, red die {current.red}
                  {withEvent && current.event && `, event die ${current.event}`}
                </span>
              )}
            </>
          ) : rolling ? (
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
        {!flat && onStyleChange && (
          <DiceStyleButton
            value={style}
            onChange={(next) => {
              if (!rolling) onStyleChange(next);
            }}
          />
        )}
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
