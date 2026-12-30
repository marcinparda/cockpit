import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { environments } from '@cockpit-app/shared-utils';
import { queryKeys } from '@cockpit-app/shared-react-data-access';
import {
  createNarratorGameMock,
  createNarratorRecordingMock,
} from '../mocks/narrator';
import type { NarratorGame } from '../schemas';
import {
  useNarratorAccess,
  useNarratorGames,
  useNarratorMutations,
} from './useNarrator';

const mocks = vi.hoisted(() => ({
  fetcher: vi.fn(),
  granted: new Set<string>(),
}));

vi.mock('@cockpit-app/common-shared-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetcher: mocks.fetcher,
}));

vi.mock('@cockpit-app/shared-react-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useHasPermission: (feature: string, action: string) => ({
    hasPermission: mocks.granted.has(`${feature}:${action}`),
  }),
}));

const GAMES = `${environments.apiUrl}/api/v1/meeple/narrator/games`;

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }
  return { wrapper, invalidate, client };
}

/** The request the last fetcher call sent: URL, method and parsed JSON body. */
function lastRequest() {
  const { url, options } = mocks.fetcher.mock.calls.at(-1)?.[0] ?? {};
  const body = options?.body;
  return {
    url,
    method: options?.method,
    body: typeof body === 'string' ? JSON.parse(body) : body,
  };
}

describe('useNarrator', () => {
  beforeEach(() => {
    mocks.fetcher.mockReset();
    mocks.granted.clear();
  });

  it('loads the games from the games list', async () => {
    const game = createNarratorGameMock();
    mocks.fetcher.mockResolvedValue([game]);

    const { result } = renderHook(() => useNarratorGames(), {
      wrapper: setup().wrapper,
    });

    await waitFor(() => expect(result.current.data).toEqual([game]));
    expect(lastRequest()).toEqual({
      url: GAMES,
      method: undefined,
      body: undefined,
    });
  });

  it('gives one flag per action of the meeple Permission', () => {
    mocks.granted.add('meeple:create').add('meeple:delete');

    const { result } = renderHook(() => useNarratorAccess());

    expect(result.current).toEqual({
      create: true,
      update: false,
      delete: true,
    });
  });

  it.each([
    {
      name: 'createGame',
      run: (m: Mutations) => m.createGame.mutateAsync('Azul'),
      url: GAMES,
      method: 'POST',
      body: { name: 'Azul' },
    },
    {
      name: 'renameGame',
      run: (m: Mutations) =>
        m.renameGame.mutateAsync({ gameId: 'g1', name: 'Catan 2' }),
      url: `${GAMES}/g1`,
      method: 'PATCH',
      body: { name: 'Catan 2' },
    },
    {
      name: 'deleteGame',
      run: (m: Mutations) => m.deleteGame.mutateAsync('g1'),
      url: `${GAMES}/g1`,
      method: 'DELETE',
      body: undefined,
    },
    {
      name: 'renameRecording',
      run: (m: Mutations) =>
        m.renameRecording.mutateAsync({
          gameId: 'g1',
          recordingId: 'r1',
          name: 'Night',
        }),
      url: `${GAMES}/g1/recordings/r1`,
      method: 'PATCH',
      body: { name: 'Night' },
    },
    {
      name: 'reorderRecordings',
      run: (m: Mutations) =>
        m.reorderRecordings.mutateAsync({
          gameId: 'g1',
          recordingIds: ['r2', 'r1'],
        }),
      url: `${GAMES}/g1/order`,
      method: 'PUT',
      body: { recording_ids: ['r2', 'r1'] },
    },
    {
      name: 'deleteRecording',
      run: (m: Mutations) =>
        m.deleteRecording.mutateAsync({ gameId: 'g1', recordingId: 'r1' }),
      url: `${GAMES}/g1/recordings/r1`,
      method: 'DELETE',
      body: undefined,
    },
  ])(
    '$name sends $method to its URL and refreshes the games',
    async ({ run, url, method, body }) => {
      mocks.fetcher.mockResolvedValue(undefined);
      const { wrapper, invalidate } = setup();
      const { result } = renderHook(() => useNarratorMutations(), { wrapper });

      await act(() => run(result.current));

      expect(lastRequest()).toEqual({ url, method, body });
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: queryKeys.meeple.narratorGames(),
      });
    },
  );

  it('uploads a recording as the file field of a form', async () => {
    mocks.fetcher.mockResolvedValue(undefined);
    const file = new File(['a'], 'a.wav', { type: 'audio/wav' });
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useNarratorMutations(), { wrapper });

    await act(() =>
      result.current.uploadRecording.mutateAsync({ gameId: 'g1', file }),
    );

    const { url, method, body } = lastRequest();
    expect(url).toBe(`${GAMES}/g1/recordings`);
    expect(method).toBe('POST');
    expect((body as FormData).get('file')).toBe(file);
    expect((body as FormData).has('duration_seconds')).toBe(false);
    expect(invalidate).toHaveBeenCalled();
  });

  it('sends the measured duration with the recording', async () => {
    mocks.fetcher.mockResolvedValue(undefined);
    const file = new File(['a'], 'a.wav', { type: 'audio/wav' });
    const { wrapper } = setup();
    const { result } = renderHook(() => useNarratorMutations(), { wrapper });

    await act(() =>
      result.current.uploadRecording.mutateAsync({
        gameId: 'g1',
        file,
        durationSeconds: 14.2,
      }),
    );

    expect((lastRequest().body as FormData).get('duration_seconds')).toBe(
      '14.2',
    );
  });
});

type Mutations = ReturnType<typeof useNarratorMutations>;

describe('reordering recordings', () => {
  const rules = createNarratorRecordingMock({ id: 'r1', name: 'Rules' });
  const night = createNarratorRecordingMock({ id: 'r2', name: 'Night' });
  const game = createNarratorGameMock({ id: 'g1', recordings: [rules, night] });
  const names = (games: NarratorGame[] | undefined) =>
    games?.[0].recordings.map((r) => r.name);

  it('shows the new order before the API answers', async () => {
    let answer: (value: undefined) => void = () => undefined;
    mocks.fetcher.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { wrapper, client } = setup();
    client.setQueryData(queryKeys.meeple.narratorGames(), [game]);
    const { result } = renderHook(() => useNarratorMutations(), { wrapper });

    act(() => {
      result.current.reorderRecordings.mutate({
        gameId: 'g1',
        recordingIds: ['r2', 'r1'],
      });
    });

    await waitFor(() =>
      expect(
        names(client.getQueryData(queryKeys.meeple.narratorGames())),
      ).toEqual(['Night', 'Rules']),
    );
    await act(async () => answer(undefined));
  });

  it('puts the old order back when the API refuses', async () => {
    mocks.fetcher.mockRejectedValue(new Error('no'));
    const { wrapper, client } = setup();
    client.setQueryData(queryKeys.meeple.narratorGames(), [game]);
    const { result } = renderHook(() => useNarratorMutations(), { wrapper });

    await act(() =>
      result.current.reorderRecordings
        .mutateAsync({ gameId: 'g1', recordingIds: ['r2', 'r1'] })
        .catch(() => undefined),
    );

    expect(
      names(client.getQueryData(queryKeys.meeple.narratorGames())),
    ).toEqual(['Rules', 'Night']);
  });
});
