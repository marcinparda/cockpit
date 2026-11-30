## Optimistic Updates

Every mutation in cockpit-app is optimistic by default: the UI changes at once, and the server catches up. Why cache-based with a shared hook: [ADR 0006](../../adr/0006-optimistic-updates-via-shared-cache-hook.md).

### Use `useOptimisticMutation`
Write mutations with `useOptimisticMutation` (`@cockpit-app/shared-react-data-access`), not bare `useMutation`. The call site supplies only:

| Option | What |
|---|---|
| `mutationFn` | The API call. Send ids through `resolveId(id)` when they can be temporary. |
| `queryKeys` | Cache entries the updater writes (static or `(vars) => keys`). Prefix match; `exact: true` for one entry whose prefix also holds other shapes (e.g. `['habits']` vs `['habits','entries',…]`). |
| `updater(old, vars, context)` | Pure: computes the next cache value from its arguments alone, never mutates `old`, never reads other cache entries or state (the hook replays it on rollback). Anything else it needs (e.g. a category name for display) travels in `vars`, filled at the call site, and `mutationFn` leaves it out of the request. Return `old` unchanged when it is `undefined`. |
| `errorMessage` | Toast title on failure, e.g. `'Could not save check-in'`. |
| `invalidateKeys` | Derived server data to refetch on settle (streaks, stats). Never recompute it client-side. |
| `scope(vars)` | Id to queue behind; see "Creates and their children". |
| `create: { realId }` | Marks a create; see below. |
| `optimistic: false` | Opt-out; see below. |

The hook does the rest, so call sites can't forget a step: cancels in-flight queries on `queryKeys`, snapshots, writes through the updater, rolls back on error (restoring what this mutation overwrote, then replaying the later optimistic writes on top, so they survive), shows one error toast per `errorMessage` with the error message as its description (no retry action), and refetches on settle. The settle refetch is skipped while another mutation touching an overlapping key is still in flight; the last one to finish refetches for all of them, so a late refetch never overwrites newer optimistic state.

### Pending items
The hook flags every item the updater writes with `_pending: true` (new or replaced array items by reference, or the whole object). The flag disappears when the settle refetch replaces the cache. Type cached items as `Pending<T>` where the flag is read; test it with `isPendingItem(item)`.

- Render a Pending item at 50% opacity (`opacity-50`, or `opacity: 0.5` where the component already sets opacity inline, as `SortableHabitRow` does while dragging). Pending is cleared by the server data, never by the client.
- Deletes have no pending state: the row disappears at once and comes back with a toast if the server refuses.
- A Pending item's detail route and links are inert until it is real: the server does not know its id yet.
- App UI components read `_pending?: true` from their narrow prop shape (e.g. `SortableHabit`); they never import the helper from data-access.

### Creates and their children
The API generates ids, so a create inserts the item under a temporary client id (`create: { realId: (data) => data.id }`; the updater's context is then typed `{ tempId: string }`, no cast needed). Fill server defaults on the pending item from the App's zod schema (`HabitSchema.parse`), never hard-coded copies. On success the temp id maps to the real one; the settle refetch replaces the item.

- Children of a Pending item (entries, edits, deletes) pass `scope: (vars) => parentId`. Mutations in one scope run one at a time, in call order, after the parent's create. A create queues under its own temp id, so the two meet.
- Inside `mutationFn`, wrap every id that may be temporary in `resolveId(id)`: it returns the real id at execution time.
- If the create fails, `resolveId` cancels each queued child: its optimistic write is rolled back and it shows no toast. One failure, one toast.
- Scope per parent also serialises rapid toggles on a real item, so the last tap wins.

### Opting out
`optimistic: false` waits for the server before touching the cache (still refetches on settle and toasts on error). Allowed only with a one-line reason comment at the call site, and only for a strong reason: authentication flows, irreversible external side effects, uploads. These are examples, not a closed list.

```ts
// Not optimistic: the API sends the push immediately and it can't be undone.
optimistic: false,
```

### Toaster
Every App that has mutations mounts one `<Toaster />` (`@cockpit-app/shared-react-ui`) in its providers or `main.tsx`, never inside a page: a second Toaster shows every toast twice. Specs that assert a toast render their own `<Toaster />`.

### Testing
Test at the network boundary: a real `QueryClientProvider`, real hooks and components, only `fetch` (or the `mutationFn`) stubbed with deferred responses the test resolves or rejects by hand. Don't `vi.mock` mutation hooks or assert on `onMutate` internals. Reference specs: `useOptimisticMutation.spec.tsx` (`shared-react-data-access`) and `TodayPage.optimistic.spec.tsx` (`habits-feature`).
