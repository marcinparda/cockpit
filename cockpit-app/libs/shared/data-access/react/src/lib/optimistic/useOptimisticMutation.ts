import {
  hashKey,
  partialMatchKey,
  useMutation,
  useQueryClient,
  type MutateOptions,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { markPending } from './pending';
import {
  createTempId,
  failTempId,
  ParentCreateFailedError,
  scopeIdOf,
  settleTempId,
} from './tempIds';

export interface UpdaterContext {
  /** The temporary id of the item a create inserts; set when `create` is. */
  tempId?: string;
}

export interface OptimisticMutationOptions<TData, TVars, TCache> {
  mutationFn: (vars: TVars) => Promise<TData>;
  /** Cache entries the updater writes, matched by prefix unless `exact`. */
  queryKeys: QueryKey[] | ((vars: TVars) => QueryKey[]);
  exact?: boolean;
  /** Pure: returns the next cache value. Must not mutate `old`. */
  updater: (
    old: TCache | undefined,
    vars: TVars,
    context: UpdaterContext,
  ) => TCache | undefined;
  /** Toast title on failure; the error message becomes the description. */
  errorMessage: string;
  /** Extra keys refetched on settle, for derived server data (e.g. streaks). */
  invalidateKeys?: QueryKey[] | ((vars: TVars) => QueryKey[]);
  /**
   * The id this mutation queues behind. Mutations with the same scope run one
   * at a time in call order, so a child of a pending item runs after its
   * create. A create queues under its own temp id.
   */
  scope?: (vars: TVars) => string | undefined;
  /** Marks a create: a temp id is minted and mapped to `realId(data)`. */
  create?: { realId: (data: TData) => string };
  /**
   * `false` waits for the server before touching the cache. Only with a
   * one-line reason comment at the call site (auth, irreversible side
   * effects, uploads).
   */
  optimistic?: boolean;
}

interface Envelope<TVars> {
  vars: TVars;
  tempId?: string;
  slot: Slot;
  /** Identifies this call among the in-flight mutations. */
  token: symbol;
}

/** Cache entries as they were before the optimistic write. */
type Snapshot = [QueryKey, unknown][];

// ---- Serial queue per scope ----------------------------------------------

interface Slot {
  /** Resolves when every earlier mutation in the scope has finished. */
  turn: Promise<void>;
  release: () => void;
}

const queues = new Map<string, Promise<void>>();

const freeSlot: Slot = { turn: Promise.resolve(), release: () => undefined };

/** Taken synchronously at `mutate` time, so call order is queue order. */
function takeSlot(scopeId: string | undefined): Slot {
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

// ---- Settle-time invalidation ----------------------------------------------

interface InFlight {
  token: symbol;
  keys: QueryKey[];
}

interface ClientState {
  inFlight: InFlight[];
  deferred: QueryKey[];
}

const clientStates = new WeakMap<QueryClient, ClientState>();

function stateOf(client: QueryClient): ClientState {
  let state = clientStates.get(client);
  if (!state) {
    state = { inFlight: [], deferred: [] };
    clientStates.set(client, state);
  }
  return state;
}

const overlaps = (a: QueryKey, b: QueryKey) =>
  partialMatchKey(a, b) || partialMatchKey(b, a);

/**
 * Refetches `keys` plus anything deferred earlier, except keys another
 * in-flight mutation touches: their refetch would overwrite its optimistic
 * write with stale data. Those wait for the last overlapping mutation.
 */
function settle(client: QueryClient, token: symbol, keys: QueryKey[]) {
  const state = stateOf(client);
  state.inFlight = state.inFlight.filter((m) => m.token !== token);
  const busy = (key: QueryKey) =>
    state.inFlight.some((m) => m.keys.some((k) => overlaps(k, key)));
  const candidates = [
    ...new Map([...state.deferred, ...keys].map((k) => [hashKey(k), k])).values(),
  ];
  state.deferred = candidates.filter(busy);
  for (const key of candidates.filter((k) => !busy(k))) {
    void client.invalidateQueries({ queryKey: key });
  }
}

// ---- Hook -------------------------------------------------------------------

const resolveKeys = <TVars>(
  keys: QueryKey[] | ((vars: TVars) => QueryKey[]) | undefined,
  vars: TVars,
) => (typeof keys === 'function' ? keys(vars) : (keys ?? []));

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * A mutation that updates the cache before the server answers. See
 * docs/standards/frontend/optimistic-updates.md for when and how to use it.
 */
export function useOptimisticMutation<TData, TVars, TCache>(
  options: OptimisticMutationOptions<TData, TVars, TCache>,
) {
  const client = useQueryClient();
  const optimistic = options.optimistic ?? true;

  const mutation = useMutation<TData, Error, Envelope<TVars>, Snapshot>({
    mutationFn: async ({ vars, tempId, slot }) => {
      await slot.turn;
      try {
        const data = await options.mutationFn(vars);
        if (tempId && options.create) {
          settleTempId(tempId, options.create.realId(data));
        }
        return data;
      } catch (error) {
        if (tempId) failTempId(tempId);
        throw error;
      } finally {
        slot.release();
      }
    },
    onMutate: async ({ vars, tempId, token }) => {
      const keys = resolveKeys(options.queryKeys, vars);
      stateOf(client).inFlight.push({
        token,
        keys: [...keys, ...resolveKeys(options.invalidateKeys, vars)],
      });
      if (!optimistic) return [];

      const filters = keys.map((queryKey) => ({ queryKey, exact: options.exact }));
      await Promise.all(filters.map((f) => client.cancelQueries(f)));
      const entries = filters.flatMap((f) => client.getQueriesData(f));
      for (const f of filters) {
        client.setQueriesData<TCache>(f, (old) =>
          markPending(old, options.updater(old, vars, { tempId })),
        );
      }
      return entries;
    },
    onError: (error, _envelope, snapshot) => {
      for (const [key, data] of snapshot ?? []) {
        client.setQueryData(key, data);
      }
      if (error instanceof ParentCreateFailedError) return;
      toast.error(options.errorMessage, {
        id: options.errorMessage,
        description: reasonOf(error),
      });
    },
    onSettled: (_data, _error, { vars, slot, token }) => {
      slot.release();
      settle(client, token, [
        ...resolveKeys(options.queryKeys, vars),
        ...resolveKeys(options.invalidateKeys, vars),
      ]);
    },
  });

  /**
   * Called synchronously from `mutate`: mints the temp id of a create and
   * takes the queue slot now, so call order is queue order.
   */
  const wrap = (vars: TVars) => {
    const tempId = options.create ? createTempId() : undefined;
    const scopeId = options.scope?.(vars) ?? tempId;
    return {
      vars,
      tempId,
      slot: takeSlot(scopeId === undefined ? undefined : scopeIdOf(scopeId)),
      token: Symbol('optimistic-mutation'),
    };
  };

  /** Hands per-call callbacks the caller's variables, not the envelope. */
  const unwrapOptions = (
    callOptions?: MutateOptions<TData, Error, TVars, unknown>,
  ): MutateOptions<TData, Error, Envelope<TVars>, Snapshot> | undefined =>
    callOptions && {
      onSuccess: (data, envelope, context) =>
        callOptions.onSuccess?.(data, envelope.vars, context),
      onError: (error, envelope, context) =>
        callOptions.onError?.(error, envelope.vars, context),
      onSettled: (data, error, envelope, context) =>
        callOptions.onSettled?.(data, error, envelope.vars, context),
    };

  return {
    ...mutation,
    variables: mutation.variables?.vars,
    mutate: (
      vars: TVars,
      callOptions?: MutateOptions<TData, Error, TVars, unknown>,
    ) => mutation.mutate(wrap(vars), unwrapOptions(callOptions)),
    mutateAsync: (
      vars: TVars,
      callOptions?: MutateOptions<TData, Error, TVars, unknown>,
    ) => mutation.mutateAsync(wrap(vars), unwrapOptions(callOptions)),
  };
}
