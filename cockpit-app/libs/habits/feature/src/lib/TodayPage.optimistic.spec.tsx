import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  useHabitMutations,
  type Habit,
  type HabitEntry,
} from '@cockpit-app/habits-data-access';
import { createHabitMock } from '@cockpit-app/habits-data-access/testing';
import { Toaster } from '@cockpit-app/shared-react-ui';
import { toDateKey } from '@cockpit-app/habits-ui';
import { TodayPage } from './TodayPage';

/**
 * Optimistic check-ins against a fake API: only `fetch` is stubbed. Reads
 * answer at once from the server state; writes wait until the test answers
 * them, then apply to the server state, as a slow server would.
 */

const today = toDateKey(new Date());
const USER_ID = crypto.randomUUID();

interface PendingRequest {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
  answer: (outcome?: { fail: string }) => Promise<void>;
}

function createServer(habits: Habit[]) {
  const state = { habits: [...habits], entries: [] as HabitEntry[] };
  const writes: PendingRequest[] = [];

  const json = (data: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const apply = (method: string, path: string, body?: Record<string, unknown>) => {
    if (method === 'POST' && path === '/api/v1/habits') {
      const habit = createHabitMock({
        ...(body as Partial<Habit>),
        id: crypto.randomUUID(),
        current_streak: 0,
      });
      state.habits.push(habit);
      return json(habit, 201);
    }
    const upsert = path.match(/^\/api\/v1\/habits\/([^/]+)\/entries$/);
    if (method === 'POST' && upsert) {
      const habitId = upsert[1];
      const existing = state.entries.find(
        (e) => e.habit_id === habitId && e.logged_at === body?.['logged_at'],
      );
      const entry: HabitEntry = {
        id: existing?.id ?? crypto.randomUUID(),
        habit_id: habitId,
        user_id: USER_ID,
        logged_at: body?.['logged_at'] as string,
        boolean_value: (body?.['boolean_value'] as boolean) ?? null,
      };
      state.entries = [...state.entries.filter((e) => e !== existing), entry];
      return json(entry);
    }
    const del = path.match(/^\/api\/v1\/habits\/[^/]+\/entries\/([^/]+)$/);
    if (method === 'DELETE' && del) {
      state.entries = state.entries.filter((e) => e.id !== del[1]);
      return json(undefined, 204);
    }
    throw new Error(`Unexpected write ${method} ${path}`);
  };

  const fetchStub = vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? 'GET';
    if (method === 'GET') {
      if (url.pathname === '/api/v1/habits') return json(state.habits);
      if (url.pathname === '/api/v1/habits/entries') return json(state.entries);
      throw new Error(`Unexpected read ${url.pathname}`);
    }
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    return new Promise<Response>((resolve) => {
      writes.push({
        method,
        path: url.pathname,
        body,
        answer: async (outcome) => {
          resolve(
            outcome
              ? new Response(outcome.fail, { status: 500 })
              : apply(method, url.pathname, body),
          );
        },
      });
    });
  });

  return { state, writes, fetchStub };
}

type Server = ReturnType<typeof createServer>;

/** Stands in for the creation sheet: the real create hook, nothing else. */
function CreateRead() {
  const { createHabit } = useHabitMutations();
  return (
    <button onClick={() => createHabit.mutate({ name: 'Read', type: 'boolean' })}>
      create Read
    </button>
  );
}

function renderToday(server: Server) {
  vi.stubGlobal('fetch', server.fetchStub);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <TodayPage />
                <CreateRead />
              </>
            }
          />
          <Route path="/habits/:id" element={<p>habit detail page</p>} />
        </Routes>
        <Toaster />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const rowOf = (name: string) =>
  screen.getByRole('button', { name: `Mark ${name} done` }).closest(
    '[data-testid="log-row"]',
  ) as HTMLElement;

/** Answers the oldest unanswered write, once the client has sent it. */
async function answerNext(server: Server, outcome?: { fail: string }) {
  let next: PendingRequest | undefined;
  await waitFor(() => {
    next = server.writes[0];
    expect(next).toBeDefined();
  });
  server.writes.shift();
  await act(() => (next as PendingRequest).answer(outcome));
  return next as PendingRequest;
}

describe('TodayPage optimistic check-ins', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows a check-in dimmed at once, then at full opacity once saved', async () => {
    const server = createServer([createHabitMock({ name: 'Run' })]);
    renderToday(server);
    await screen.findByText('Run');

    await userEvent.click(screen.getByRole('button', { name: 'Mark Run done' }));

    expect(rowOf('Run')).toHaveAttribute('data-value', 'done');
    expect(rowOf('Run')).toHaveClass('opacity-50');

    await answerNext(server);

    await waitFor(() => expect(rowOf('Run')).not.toHaveClass('opacity-50'));
    expect(rowOf('Run')).toHaveAttribute('data-value', 'done');
  });

  it('applies rapid toggles in order and ends on the last tap', async () => {
    const server = createServer([createHabitMock({ name: 'Run' })]);
    renderToday(server);
    await screen.findByText('Run');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Mark Run done' }));
    await user.click(screen.getByRole('button', { name: 'Mark Run not done' }));
    await user.click(screen.getByRole('button', { name: 'Mark Run done' }));
    expect(rowOf('Run')).toHaveAttribute('data-value', 'done');

    const sent = [];
    for (let i = 0; i < 3; i++) {
      // One request at a time: the next waits for the previous answer.
      await waitFor(() => expect(server.writes).toHaveLength(1));
      sent.push((await answerNext(server)).body?.['boolean_value']);
    }

    expect(sent).toEqual([true, false, true]);
    await waitFor(() => expect(rowOf('Run')).not.toHaveClass('opacity-50'));
    expect(rowOf('Run')).toHaveAttribute('data-value', 'done');
  });

  it('removes a habit whose create fails, with one toast giving the reason', async () => {
    const server = createServer([]);
    renderToday(server);
    await screen.findByTestId('empty-state');

    await userEvent.click(screen.getByRole('button', { name: 'create Read' }));
    expect(rowOf('Read')).toHaveClass('opacity-50');

    await answerNext(server, { fail: 'name taken' });

    expect(await screen.findByText('Could not create habit')).toBeInTheDocument();
    expect(screen.getByText(/name taken/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Mark Read done' })).toBeNull(),
    );
  });

  it('queues a check-in on a pending habit and sends it after the create', async () => {
    const server = createServer([]);
    renderToday(server);
    await screen.findByTestId('empty-state');

    await userEvent.click(screen.getByRole('button', { name: 'create Read' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark Read done' }));
    expect(rowOf('Read')).toHaveAttribute('data-value', 'done');

    const create = await answerNext(server);
    expect(create.path).toBe('/api/v1/habits');
    const realId = server.state.habits[0].id;

    const log = await answerNext(server);
    expect(log.path).toBe(`/api/v1/habits/${realId}/entries`);
    expect(log.body).toMatchObject({ logged_at: today, boolean_value: true });

    await waitFor(() => expect(rowOf('Read')).not.toHaveClass('opacity-50'));
    expect(rowOf('Read')).toHaveAttribute('data-value', 'done');
  });

  it('drops a queued check-in silently when its habit create fails', async () => {
    const server = createServer([]);
    renderToday(server);
    await screen.findByTestId('empty-state');

    await userEvent.click(screen.getByRole('button', { name: 'create Read' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark Read done' }));

    await answerNext(server, { fail: 'boom' });

    expect(await screen.findByText('Could not create habit')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('empty-state')).toBeInTheDocument());
    expect(screen.queryByText('Could not save check-in')).toBeNull();
    expect(server.writes).toHaveLength(0);
  });

  it('keeps a pending habit row from opening its detail page', async () => {
    const server = createServer([]);
    renderToday(server);
    await screen.findByTestId('empty-state');

    await userEvent.click(screen.getByRole('button', { name: 'create Read' }));
    await userEvent.click(within(rowOf('Read')).getByText('Read'));

    expect(screen.queryByText('habit detail page')).toBeNull();
    expect(rowOf('Read')).toBeInTheDocument();
  });
});
