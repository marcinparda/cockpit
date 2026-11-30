import {
  hashKey,
  partialMatchKey,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';

/**
 * Per-QueryClient bookkeeping of optimistic mutations that have not settled
 * yet (and of settled writes the server data has not replaced yet): which
 * keys they touch, so settle-time refetches wait for them, and what they
 * wrote, so a rollback can replay later writes instead of erasing them.
 */

export interface CacheFilter {
  queryKey: QueryKey;
  exact?: boolean;
}

/** One optimistic cache write, replayable on top of different data. */
export interface OptimisticWrite {
  token: symbol;
  filters: CacheFilter[];
  /** The updater with pending flagging, as applied to one cache entry. */
  apply: (old: unknown) => unknown;
  /** Each touched entry as it was right before this write, by key hash. */
  before: Map<string, [QueryKey, unknown]>;
  settled: boolean;
}

interface Pending {
  token: symbol;
  keys: QueryKey[];
}

interface ClientLog {
  inFlight: Pending[];
  /** Writes in the order they hit the cache. */
  writes: OptimisticWrite[];
  /** Keys whose refetch waits for an overlapping in-flight mutation. */
  deferred: QueryKey[];
}

const logs = new WeakMap<QueryClient, ClientLog>();

function logOf(client: QueryClient): ClientLog {
  let log = logs.get(client);
  if (!log) {
    log = { inFlight: [], writes: [], deferred: [] };
    logs.set(client, log);
  }
  return log;
}

const overlaps = (a: QueryKey, b: QueryKey) =>
  partialMatchKey(a, b) || partialMatchKey(b, a);

const matches = (filter: CacheFilter, key: QueryKey) =>
  filter.exact
    ? hashKey(filter.queryKey) === hashKey(key)
    : partialMatchKey(key, filter.queryKey);

/** Marks a mutation in flight on `keys` (its cache keys plus invalidations). */
export function trackMutation(client: QueryClient, token: symbol, keys: QueryKey[]) {
  logOf(client).inFlight.push({ token, keys });
}

/** Cancels queries, then applies `apply` to every matching entry and logs it. */
export async function writeOptimistically(
  client: QueryClient,
  token: symbol,
  filters: CacheFilter[],
  apply: (old: unknown) => unknown,
) {
  await Promise.all(filters.map((f) => client.cancelQueries(f)));
  const before = new Map<string, [QueryKey, unknown]>();
  for (const [key, data] of filters.flatMap((f) => client.getQueriesData(f))) {
    before.set(hashKey(key), [key, data]);
  }
  for (const f of filters) client.setQueriesData(f, apply);
  logOf(client).writes.push({ token, filters, apply, before, settled: false });
}

/**
 * Undoes one write: restores what it overwrote, then replays every later
 * write on top, so their optimistic state survives and their own rollback
 * later restores the rebased data, not this write's.
 */
export function rollBackWrite(client: QueryClient, token: symbol) {
  const log = logOf(client);
  const index = log.writes.findIndex((w) => w.token === token);
  if (index === -1) return;
  const [own] = log.writes.splice(index, 1);
  const later = log.writes.slice(index);
  for (const [hash, [key, restored]] of own.before) {
    let data = restored;
    for (const write of later) {
      if (!write.filters.some((f) => matches(f, key))) continue;
      write.before.set(hash, [key, data]);
      data = write.apply(data);
    }
    client.setQueryData(key, data);
  }
}

/**
 * Settles a mutation: refetches `keys` plus anything deferred earlier,
 * except keys another in-flight mutation touches, since that refetch would
 * overwrite its optimistic write with stale data. Those wait for the last
 * overlapping mutation, whose refetch also retires the settled writes.
 */
export function settleMutation(client: QueryClient, token: symbol, keys: QueryKey[]) {
  const log = logOf(client);
  log.inFlight = log.inFlight.filter((m) => m.token !== token);
  for (const write of log.writes) {
    if (write.token === token) write.settled = true;
  }
  const busy = (key: QueryKey) =>
    log.inFlight.some((m) => m.keys.some((k) => overlaps(k, key)));
  const candidates = [
    ...new Map([...log.deferred, ...keys].map((k) => [hashKey(k), k])).values(),
  ];
  log.deferred = candidates.filter(busy);
  log.writes = log.writes.filter(
    (w) => !w.settled || w.filters.some((f) => busy(f.queryKey)),
  );
  for (const key of candidates.filter((k) => !busy(k))) {
    void client.invalidateQueries({ queryKey: key });
  }
}
