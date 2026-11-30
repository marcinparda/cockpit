import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPendingItem, type Pending } from './pending';
import { resolveId } from './tempIds';
import { useOptimisticMutation } from './useOptimisticMutation';

interface Item {
  id: string;
  name: string;
}

interface Child {
  id: string;
  parentId: string;
}

/** A promise the test settles by hand, standing in for one network call. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Fake server: list endpoints read from here, mutation calls are deferred. */
function createServer(items: Item[] = []) {
  const state = { items: [...items], children: [] as Child[] };
  const calls: {
    name: string;
    args: unknown[];
    call: ReturnType<typeof deferred<unknown>>;
    answered: boolean;
  }[] = [];
  const listItems = vi.fn(async () => [...state.items]);
  const listChildren = vi.fn(async () => [...state.children]);
  const call =
    <T,>(name: string) =>
    (...args: unknown[]) => {
      const d = deferred<unknown>();
      calls.push({ name, args, call: d, answered: false });
      return d.promise as Promise<T>;
    };
  return { state, calls, listItems, listChildren, call };
}

type Server = ReturnType<typeof createServer>;

const lastCall = (server: Server, name: string) =>
  [...server.calls].reverse().find((c) => c.name === name);

/** Waits for the oldest unanswered call to `name` and marks it answered. */
async function nextCall(server: Server, name: string) {
  let found: Server['calls'][number] | undefined;
  await waitFor(() => {
    found = server.calls.find((c) => c.name === name && !c.answered);
    expect(found).toBeDefined();
  });
  const call = found as Server['calls'][number];
  call.answered = true;
  return call.call;
}

function ItemList({ server }: { server: Server }) {
  const { data } = useQuery<Pending<Item>[]>({
    queryKey: ['items'],
    queryFn: server.listItems,
  });
  const { data: children } = useQuery<Pending<Child>[]>({
    queryKey: ['items', 'children'],
    queryFn: server.listChildren,
  });
  return (
    <>
      <ul aria-label="items">
        {data?.map((item) => (
          <li
            key={item.id}
            data-id={item.id}
            data-pending={isPendingItem(item)}
          >
            {item.name}
          </li>
        ))}
      </ul>
      <ul aria-label="children">
        {children?.map((child) => (
          <li key={child.id} data-pending={isPendingItem(child)}>
            {`child of ${child.parentId}`}
          </li>
        ))}
      </ul>
    </>
  );
}

function Harness({
  server,
  optimistic = true,
}: {
  server: Server;
  optimistic?: boolean;
}) {
  const rename = useOptimisticMutation<Item, { id: string; name: string }, Item[]>({
    mutationFn: server.call<Item>('rename'),
    queryKeys: [['items']],
    exact: true,
    updater: (old, vars) =>
      old?.map((item) => (item.id === vars.id ? { ...item, ...vars } : item)),
    errorMessage: 'Could not rename item',
    optimistic,
  });
  const remove = useOptimisticMutation<void, string, Item[]>({
    mutationFn: server.call<void>('remove'),
    queryKeys: [['items']],
    exact: true,
    updater: (old, id) => old?.filter((item) => item.id !== id),
    errorMessage: 'Could not delete item',
  });
  const create = useOptimisticMutation<Item, { name: string }, Item[]>({
    mutationFn: server.call<Item>('create'),
    queryKeys: [['items']],
    exact: true,
    updater: (old, vars, { tempId }) => [
      ...(old ?? []),
      { id: tempId, name: vars.name },
    ],
    errorMessage: 'Could not create item',
    create: { realId: (item) => item.id },
  });
  const addChild = useOptimisticMutation<Child, { parentId: string }, Child[]>({
    mutationFn: ({ parentId }) =>
      server.call<Child>('addChild')(resolveId(parentId)),
    queryKeys: [['items', 'children']],
    updater: (old, vars, { tempId }) => [
      ...(old ?? []),
      { id: tempId, parentId: vars.parentId },
    ],
    errorMessage: 'Could not add child',
    create: { realId: (child) => child.id },
    scope: (vars) => vars.parentId,
  });
  return (
    <>
      <ItemList server={server} />
      <button onClick={() => rename.mutate({ id: '1', name: 'Renamed' })}>
        rename
      </button>
      <button onClick={() => rename.mutate({ id: '2', name: 'Other' })}>
        rename other
      </button>
      <button onClick={() => remove.mutate('1')}>remove</button>
      <button onClick={() => create.mutate({ name: 'Fresh' })}>create</button>
      <button
        onClick={() => {
          // Reads the parent id from the list, as a tap on the row would.
          const fresh = screen.getByText('Fresh');
          addChild.mutate({ parentId: fresh.dataset['id'] ?? '' });
        }}
      >
        add child to fresh
      </button>
    </>
  );
}

function renderHarness(server: Server, props: { optimistic?: boolean } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <Harness server={server} {...props} />
      <Toaster />
    </QueryClientProvider>,
  );
  return client;
}

const itemNames = () =>
  Array.from(
    screen.getByRole('list', { name: 'items' }).querySelectorAll('li'),
    (li) => ({ name: li.textContent, pending: li.dataset['pending'] }),
  );

const click = (name: string) =>
  act(() => screen.getByRole('button', { name }).click());

async function settle(server: Server, name: string, value?: unknown) {
  const call = await nextCall(server, name);
  await act(async () => call.resolve(value));
}

async function fail(server: Server, name: string, reason: string) {
  const call = await nextCall(server, name);
  await act(async () => call.reject(new Error(reason)));
}

describe('useOptimisticMutation', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the change at once as pending, then the confirmed server state', async () => {
    const server = createServer([{ id: '1', name: 'Old' }]);
    renderHarness(server);
    await screen.findByText('Old');

    click('rename');

    await waitFor(() =>
      expect(itemNames()).toEqual([{ name: 'Renamed', pending: 'true' }]),
    );

    server.state.items = [{ id: '1', name: 'Renamed' }];
    await settle(server, 'rename', { id: '1', name: 'Renamed' });

    await waitFor(() =>
      expect(itemNames()).toEqual([{ name: 'Renamed', pending: 'false' }]),
    );
  });

  it('rolls back and shows one toast with the reason when the server fails', async () => {
    const server = createServer([{ id: '1', name: 'Old' }]);
    renderHarness(server);
    await screen.findByText('Old');

    click('rename');
    await screen.findByText('Renamed');
    await fail(server, 'rename', 'HTTP 500: boom');

    expect(await screen.findByText('Could not rename item')).toBeInTheDocument();
    expect(screen.getByText('HTTP 500: boom')).toBeInTheDocument();
    await waitFor(() =>
      expect(itemNames()).toEqual([{ name: 'Old', pending: 'false' }]),
    );
  });

  it('shows one toast when the same action fails repeatedly', async () => {
    const server = createServer([{ id: '1', name: 'Old' }]);
    renderHarness(server);
    await screen.findByText('Old');

    click('rename');
    await fail(server, 'rename', 'HTTP 500: boom');
    await screen.findByText('Could not rename item');
    click('rename');
    await fail(server, 'rename', 'HTTP 500: boom');

    await waitFor(() =>
      expect(screen.getAllByText('Could not rename item')).toHaveLength(1),
    );
  });

  it('removes a deleted item at once without a pending state and restores it on failure', async () => {
    const server = createServer([{ id: '1', name: 'Old' }]);
    renderHarness(server);
    await screen.findByText('Old');

    click('remove');
    await waitFor(() => expect(itemNames()).toEqual([]));

    await fail(server, 'remove', 'HTTP 404: gone');

    expect(await screen.findByText('Could not delete item')).toBeInTheDocument();
    await waitFor(() =>
      expect(itemNames()).toEqual([{ name: 'Old', pending: 'false' }]),
    );
  });

  it('does not refetch while another mutation on the same key is in flight', async () => {
    const server = createServer([
      { id: '1', name: 'Old' },
      { id: '2', name: 'Two' },
    ]);
    renderHarness(server);
    await screen.findByText('Old');
    const fetchesBefore = server.listItems.mock.calls.length;

    click('rename');
    click('rename other');

    server.state.items = [
      { id: '1', name: 'Renamed' },
      { id: '2', name: 'Two' },
    ];
    await settle(server, 'rename', {});
    // The second rename is still in flight: refetching now would flash "Two".
    expect(server.listItems.mock.calls.length).toBe(fetchesBefore);
    expect(itemNames()).toEqual([
      { name: 'Renamed', pending: 'true' },
      { name: 'Other', pending: 'true' },
    ]);

    server.state.items = [
      { id: '1', name: 'Renamed' },
      { id: '2', name: 'Other' },
    ];
    await settle(server, 'rename', {});

    await waitFor(() =>
      expect(itemNames()).toEqual([
        { name: 'Renamed', pending: 'false' },
        { name: 'Other', pending: 'false' },
      ]),
    );
    expect(server.listItems.mock.calls.length).toBe(fetchesBefore + 1);
  });

  it('keeps a later optimistic write when an earlier one rolls back', async () => {
    const server = createServer([
      { id: '1', name: 'Old' },
      { id: '2', name: 'Two' },
    ]);
    renderHarness(server);
    await screen.findByText('Old');

    click('rename');
    click('rename other');
    await fail(server, 'rename', 'HTTP 500: boom');

    await waitFor(() =>
      expect(itemNames()).toEqual([
        { name: 'Old', pending: 'false' },
        { name: 'Other', pending: 'true' },
      ]),
    );

    // The later write's own rollback now lands on the rebased state.
    await fail(server, 'rename', 'HTTP 500: boom');
    await waitFor(() =>
      expect(itemNames()).toEqual([
        { name: 'Old', pending: 'false' },
        { name: 'Two', pending: 'false' },
      ]),
    );
  });

  it('writes nothing up front with optimistic: false and refetches after the server answers', async () => {
    const server = createServer([{ id: '1', name: 'Old' }]);
    renderHarness(server, { optimistic: false });
    await screen.findByText('Old');

    click('rename');
    await waitFor(() => expect(lastCall(server, 'rename')).toBeDefined());
    expect(itemNames()).toEqual([{ name: 'Old', pending: 'false' }]);

    server.state.items = [{ id: '1', name: 'Renamed' }];
    await settle(server, 'rename', {});

    await waitFor(() =>
      expect(itemNames()).toEqual([{ name: 'Renamed', pending: 'false' }]),
    );
  });

  describe('creates and their children', () => {
    const pendingItemId = (client: QueryClient) =>
      client.getQueryData<Item[]>(['items'])?.find((i) => i.name === 'Fresh')
        ?.id;

    it('queues a child of a pending item and sends it with the real id after the create', async () => {
      const server = createServer([]);
      const client = renderHarness(server);
      await waitFor(() => expect(server.listItems).toHaveBeenCalled());

      click('create');
      await waitFor(() =>
        expect(itemNames()).toEqual([{ name: 'Fresh', pending: 'true' }]),
      );
      const tempId = pendingItemId(client) as string;

      click('add child to fresh');

      expect(await screen.findByText(`child of ${tempId}`)).toBeInTheDocument();
      expect(lastCall(server, 'addChild')).toBeUndefined();

      server.state.items = [{ id: 'real-1', name: 'Fresh' }];
      await settle(server, 'create', { id: 'real-1', name: 'Fresh' });

      await waitFor(() => expect(lastCall(server, 'addChild')).toBeDefined());
      expect(lastCall(server, 'addChild')?.args).toEqual(['real-1']);
    });

    it('keeps queuing children behind earlier ones after the create succeeds', async () => {
      const server = createServer([]);
      renderHarness(server);
      await waitFor(() => expect(server.listItems).toHaveBeenCalled());

      click('create');
      await screen.findByText('Fresh');
      click('add child to fresh');
      server.state.items = [{ id: 'real-1', name: 'Fresh' }];
      await settle(server, 'create', { id: 'real-1', name: 'Fresh' });
      await waitFor(() => expect(lastCall(server, 'addChild')).toBeDefined());

      // The list still holds the temp id (its refetch waits for the child).
      click('add child to fresh');

      await act(async () => undefined);
      expect(server.calls.filter((c) => c.name === 'addChild')).toHaveLength(1);
      await settle(server, 'addChild', { id: 'c1', parentId: 'real-1' });
      await waitFor(() =>
        expect(server.calls.filter((c) => c.name === 'addChild')).toHaveLength(2),
      );
    });

    it('drops a pending item and its queued children with one toast when the create fails', async () => {
      const server = createServer([]);
      const client = renderHarness(server);
      await waitFor(() => expect(server.listItems).toHaveBeenCalled());

      click('create');
      await screen.findByText('Fresh');
      const tempId = pendingItemId(client) as string;
      click('add child to fresh');
      await screen.findByText(`child of ${tempId}`);

      await fail(server, 'create', 'HTTP 422: name taken');

      expect(await screen.findByText('Could not create item')).toBeInTheDocument();
      await waitFor(() => expect(itemNames()).toEqual([]));
      await waitFor(() =>
        expect(screen.queryByText(`child of ${tempId}`)).not.toBeInTheDocument(),
      );
      expect(screen.queryByText('Could not add child')).not.toBeInTheDocument();
      expect(lastCall(server, 'addChild')).toBeUndefined();
    });
  });
});
