import {
  useMutation,
  useQueryClient,
  type MutateOptions,
  type QueryKey,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  rollBackWrite,
  settleMutation,
  trackMutation,
  writeOptimistically,
} from './inFlight';
import { markPending } from './pending';
import { takeSlot, type Slot } from './scopeQueue';
import {
  createTempId,
  failTempId,
  ParentCreateFailedError,
  scopeIdOf,
  settleTempId,
} from './tempIds';

/** What a create's updater gets besides `old` and `vars`. */
export interface CreateUpdaterContext {
  /** The temporary id to give the inserted item. */
  tempId: string;
}

interface BaseOptions<TData, TVars, TCache, TContext> {
  mutationFn: (vars: TVars) => Promise<TData>;
  /** Cache entries the updater writes, matched by prefix unless `exact`. */
  queryKeys: QueryKey[] | ((vars: TVars) => QueryKey[]);
  exact?: boolean;
  /** Pure: returns the next cache value from its arguments alone. Must not mutate `old`. */
  updater: (
    old: TCache | undefined,
    vars: TVars,
    context: TContext,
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
  /**
   * `false` waits for the server before touching the cache. Only with a
   * one-line reason comment at the call site (auth, irreversible side
   * effects, uploads).
   */
  optimistic?: boolean;
}

export interface OptimisticMutationOptions<TData, TVars, TCache>
  extends BaseOptions<TData, TVars, TCache, Record<string, never>> {
  create?: undefined;
}

export interface OptimisticCreateOptions<TData, TVars, TCache>
  extends BaseOptions<TData, TVars, TCache, CreateUpdaterContext> {
  /** Marks a create: a temp id is minted and mapped to `realId(data)`. */
  create: { realId: (data: TData) => string };
}

type AnyOptions<TData, TVars, TCache> = BaseOptions<
  TData,
  TVars,
  TCache,
  { tempId?: string }
> & { create?: { realId: (data: TData) => string } };

interface Envelope<TVars> {
  vars: TVars;
  tempId?: string;
  slot: Slot;
  /** Identifies this call among the in-flight mutations. */
  token: symbol;
}

const resolveKeys = <TVars>(
  keys: QueryKey[] | ((vars: TVars) => QueryKey[]) | undefined,
  vars: TVars,
) => (typeof keys === 'function' ? keys(vars) : (keys ?? []));

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

function useOptimisticMutationImpl<TData, TVars, TCache>(
  options: AnyOptions<TData, TVars, TCache>,
) {
  const client = useQueryClient();
  const optimistic = options.optimistic ?? true;

  const mutation = useMutation<TData, Error, Envelope<TVars>>({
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
      trackMutation(client, token, [
        ...keys,
        ...resolveKeys(options.invalidateKeys, vars),
      ]);
      if (!optimistic) return;
      await writeOptimistically(
        client,
        token,
        keys.map((queryKey) => ({ queryKey, exact: options.exact })),
        (old) =>
          markPending(old, options.updater(old as TCache, vars, { tempId })),
      );
    },
    onError: (error, { token }) => {
      rollBackWrite(client, token);
      if (error instanceof ParentCreateFailedError) return;
      toast.error(options.errorMessage, {
        id: options.errorMessage,
        description: messageOf(error),
      });
    },
    onSettled: (_data, _error, { vars, slot, token }) => {
      slot.release();
      settleMutation(client, token, [
        ...resolveKeys(options.queryKeys, vars),
        ...resolveKeys(options.invalidateKeys, vars),
      ]);
    },
  });

  /**
   * Called synchronously from `mutate`: mints the temp id of a create and
   * takes the queue slot now, so call order is queue order.
   */
  const wrap = (vars: TVars): Envelope<TVars> => {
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
  ): MutateOptions<TData, Error, Envelope<TVars>> | undefined =>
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

export type OptimisticMutationResult<TData, TVars> = ReturnType<
  typeof useOptimisticMutationImpl<TData, TVars, unknown>
>;

/**
 * A mutation that updates the cache before the server answers. See
 * docs/standards/frontend/optimistic-updates.md for when and how to use it.
 * With `create`, the updater gets the temp id to insert the item under.
 */
export function useOptimisticMutation<TData, TVars, TCache>(
  options: OptimisticCreateOptions<TData, TVars, TCache>,
): OptimisticMutationResult<TData, TVars>;
export function useOptimisticMutation<TData, TVars, TCache>(
  options: OptimisticMutationOptions<TData, TVars, TCache>,
): OptimisticMutationResult<TData, TVars>;
export function useOptimisticMutation<TData, TVars, TCache>(
  options:
    | OptimisticCreateOptions<TData, TVars, TCache>
    | OptimisticMutationOptions<TData, TVars, TCache>,
) {
  // Each overload's updater accepts the context its `create` setting yields.
  return useOptimisticMutationImpl(options as AnyOptions<TData, TVars, TCache>);
}
