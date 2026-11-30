/**
 * A cached item the server has not confirmed yet (a Pending item). The flag
 * is written by `useOptimisticMutation` and disappears when the settle
 * refetch replaces the cache with server data.
 */
export type Pending<T> = T & { _pending?: true };

export function isPendingItem(item: unknown): boolean {
  return (
    typeof item === 'object' &&
    item !== null &&
    (item as { _pending?: unknown })._pending === true
  );
}

function withPendingFlag<T>(item: T): T {
  if (typeof item !== 'object' || item === null) return item;
  return { ...item, _pending: true };
}

/**
 * Flags what an updater wrote: array items that are new or replaced (by
 * reference), or the whole object when it changed. Removed items need no
 * flag: deletes have no pending state.
 */
export function markPending<T>(before: T | undefined, after: T | undefined) {
  if (after === undefined || after === before) return after;
  if (!Array.isArray(after)) return withPendingFlag(after);
  const untouched = new Set<unknown>(Array.isArray(before) ? before : []);
  return after.map((item: unknown) =>
    untouched.has(item) ? item : withPendingFlag(item),
  ) as T;
}
