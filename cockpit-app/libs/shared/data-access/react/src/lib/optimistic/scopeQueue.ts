/**
 * One serial queue per scope id: mutations in a scope run one at a time, in
 * the order their slots were taken.
 */

export interface Slot {
  /** Resolves when every earlier mutation in the scope has finished. */
  turn: Promise<void>;
  /** Lets the next mutation in the scope run. Safe to call twice. */
  release: () => void;
}

const queues = new Map<string, Promise<void>>();

const freeSlot: Slot = { turn: Promise.resolve(), release: () => undefined };

/** Take it synchronously at `mutate` time, so call order is queue order. */
export function takeSlot(scopeId: string | undefined): Slot {
  if (scopeId === undefined) return freeSlot;
  const turn = queues.get(scopeId) ?? Promise.resolve();
  let release!: () => void;
  const done = new Promise<void>((resolve) => (release = resolve));
  const tail = turn.then(() => done);
  queues.set(scopeId, tail);
  return {
    turn,
    release: () => {
      release();
      if (queues.get(scopeId) === tail) queues.delete(scopeId);
    },
  };
}
