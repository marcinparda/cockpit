# Optimistic updates write the query cache through one shared hook

The Apps talk to an API on a Raspberry Pi behind Cloudflare, so waiting for each round-trip makes taps feel slow. Every cockpit-app mutation is optimistic by default, and the optimistic state lives in the TanStack Query cache: `useOptimisticMutation` cancels, snapshots, writes through a pure updater, flags written items as Pending items, rolls back with a toast on error and refetches on settle. Call sites supply only the API call, keys, updater and message, so no step can be forgotten.

## Considered options

- **Variables-based rendering** (render `mutation.variables` next to cached data, no cache writes): simpler and no rollback. Rejected because every component reading the data would have to merge pending variables itself, and that breaks down for derived views (the Today week strip, category groups) and for children of a pending create.
- **Cache writes at each call site** (the TanStack Query recipe repeated per mutation): rejected because the steps (cancel, snapshot, rollback, toast, deferred invalidation, pending flag) are easy to get subtly wrong, and each copy drifts.

## Consequences

- The API generates ids, so creates need a temporary client id, a temp-to-real id map and a per-parent serial queue for mutations on a pending item. If the API ever accepts client-generated ids, the queue and the id map can be dropped.
- The queue is a small promise chain in the hook keyed by `scope(vars)`, not TanStack Query's `scope` option: that option is fixed per `useMutation` call, while one hook instance (e.g. the Today page's check-ins) serves many parents.
- Rollback restores the snapshot taken before this mutation's write, so a failure can also undo a later optimistic write on the same entry; the settle refetch then restores server truth.
- Derived server data (streaks, stats) is never recomputed client-side; it is briefly stale until the settle refetch.
