import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DragEndEvent } from '@dnd-kit/core';
import type { NarratorGame } from '@cockpit-app/meeple-data-access';
import { createNarratorGameMock } from '@cockpit-app/meeple-data-access/testing';
import { MemoryRouter } from 'react-router-dom';
import { NarratorPage } from './NarratorPage';

const mocks = vi.hoisted(() => ({
  games: { data: undefined, isError: false, isLoading: false } as {
    data?: NarratorGame[];
    isError: boolean;
    isLoading: boolean;
  },
  access: { create: false, update: false, delete: false },
  createGame: { mutate: vi.fn(), isError: false, error: null },
  uploadRecording: { mutateAsync: vi.fn() },
  other: { mutateAsync: vi.fn() },
  fetchAudio: vi.fn(),
  measureDuration: vi.fn(),
  dragEnd: (() => undefined) as (event: DragEndEvent) => void,
}));

vi.mock('./narrator/duration', () => ({
  measureDuration: mocks.measureDuration,
}));

// jsdom can't drive a real drag; capture the drag-end handler instead.
vi.mock('@dnd-kit/core', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  DndContext: ({
    onDragEnd,
    children,
  }: {
    onDragEnd: (event: DragEndEvent) => void;
    children: ReactNode;
  }) => {
    mocks.dragEnd = onDragEnd;
    return children;
  },
}));

vi.mock('@cockpit-app/meeple-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNarratorGames: () => mocks.games,
  useNarratorAccess: () => mocks.access,
  useNarratorMutations: () => ({
    createGame: mocks.createGame,
    uploadRecording: mocks.uploadRecording,
    renameGame: mocks.other,
    deleteGame: mocks.other,
    renameRecording: mocks.other,
    reorderRecordings: mocks.other,
    deleteRecording: mocks.other,
  }),
  fetchRecordingAudio: mocks.fetchAudio,
}));

const played: string[] = [];
let endCurrent: () => void = () => undefined;
/** Makes the playing element report how far it got, as a browser would while playing. */
let reportProgress: (currentTime: number, duration: number) => void = () =>
  undefined;

beforeEach(() => {
  localStorage.clear();
  played.length = 0;
  mocks.games = { data: [], isError: false, isLoading: false };
  mocks.access = { create: false, update: false, delete: false };
  mocks.fetchAudio.mockImplementation(async () => new Response('sound'));
  mocks.measureDuration.mockResolvedValue(14);
  vi.stubGlobal('caches', undefined);
  URL.createObjectURL = vi.fn(() => `blob:${played.length}`);
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    played.push(this.src);
    reportProgress = (currentTime, duration) => {
      Object.defineProperty(this, 'duration', { value: duration });
      Object.defineProperty(this, 'currentTime', { value: currentTime });
      this.ondurationchange?.(new Event('durationchange'));
      this.ontimeupdate?.(new Event('timeupdate'));
    };
    endCurrent = () => this.onended?.(new Event('ended'));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(
    () => undefined,
  );
});

afterEach(() => {
  // Unmount while the audio element is still mocked: the unmount pauses it.
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function renderPage() {
  render(
    <MemoryRouter>
      <NarratorPage />
    </MemoryRouter>,
  );
}

/** Lists `game` (Catan: Rules, Night) and opens it. */
function open(game = createNarratorGameMock()) {
  mocks.games = { data: [game], isError: false, isLoading: false };
  renderPage();
  fireEvent.click(
    screen.getByRole('button', { name: (name) => name.startsWith(game.name) }),
  );
  return game;
}

describe('NarratorPage', () => {
  it('plays the recordings of a game, next and previous', async () => {
    open();

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await screen.findByText('Playing: Rules');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Playing: Night');
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    await screen.findByText('Playing: Rules');
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(played).toHaveLength(4));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByText('Paused: Rules')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await screen.findByText('Playing: Rules');
    expect(played).toHaveLength(5);
  });

  it('after a pause and resume, still stops at the end of the recording', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await screen.findByText('Playing: Rules');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await screen.findByText('Playing: Rules');

    act(() => endCurrent());

    expect(screen.getByText('Paused: Rules')).toBeInTheDocument();
    expect(mocks.fetchAudio).toHaveBeenCalledTimes(1);
  });

  it('loads a recording again when Play is pressed after it failed to load', async () => {
    mocks.fetchAudio.mockRejectedValueOnce(new Error('HTTP 500'));
    open();
    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));

    await waitFor(() => expect(played).toHaveLength(1));
    expect(mocks.fetchAudio).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Playing: Rules')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('clears the error when Play works after the browser blocked playing', async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new Error('blocked'),
    );
    open();
    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));

    await screen.findByText('Playing: Rules');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so again when the browser blocks playing a second time', async () => {
    let block: (reason: Error) => void = () => undefined;
    vi.mocked(HTMLMediaElement.prototype.play)
      .mockRejectedValueOnce(new Error('blocked'))
      .mockReturnValueOnce(
        new Promise<void>((_, reject) => {
          block = reject;
        }),
      );
    open();
    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await act(async () => block(new Error('blocked')));

    expect(screen.getByRole('alert')).toHaveTextContent('could not be played');
    expect(screen.getByText('Paused: Rules')).toBeInTheDocument();
  });

  it('plays nothing when paused while the recording is still loading', async () => {
    let finishLoad: (response: Response) => void = () => undefined;
    mocks.fetchAudio.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (finishLoad = resolve)),
    );
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));

    await act(async () => finishLoad(new Response('sound')));

    expect(played).toHaveLength(0);
    expect(screen.getByText('Paused: Rules')).toBeInTheDocument();
  });

  it('stops at the end of a recording and waits for the next press', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await screen.findByText('Playing: Rules');

    act(() => endCurrent());

    expect(screen.getByText('Paused: Rules')).toBeInTheDocument();
    expect(played).toHaveLength(1);
  });

  it('shows how far the playing recording got', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await screen.findByText('Playing: Rules');

    act(() => reportProgress(6.4, 14.2));

    expect(screen.getByText('0:06 of 0:14')).toBeInTheDocument();
  });

  it('plays the recording tapped in the list', async () => {
    open();

    fireEvent.click(screen.getByRole('button', { name: /^Night/ }));

    await screen.findByText('Playing: Night');
    expect(screen.getByText('Recording 2 of 2')).toBeInTheDocument();
  });

  it('says so when a recording cannot be played', async () => {
    mocks.fetchAudio.mockRejectedValue(new Error('HTTP 500'));
    open();

    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'could not be played',
    );
  });

  it('shows a User without the permission no managing controls', () => {
    open();

    expect(screen.queryByLabelText('Add recordings')).not.toBeInTheDocument();
  });

  it('shows the owner an error when an upload is rejected, and adds nothing', async () => {
    mocks.access = { create: true, update: true, delete: true };
    mocks.uploadRecording.mutateAsync.mockRejectedValue(
      new Error('HTTP 415: x - {"detail":"Only audio files are accepted"}'),
    );
    open();

    fireEvent.change(screen.getByLabelText('Add recordings'), {
      target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'notes.txt: Only audio files are accepted',
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('manages a game: rename, reorder, delete a recording, delete the game', async () => {
    mocks.access = { create: true, update: true, delete: true };
    mocks.other.mutateAsync.mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const catan = open();
    const [rules, night] = catan.recordings;

    act(() =>
      mocks.dragEnd({
        active: { id: rules.id },
        over: { id: night.id },
      } as DragEndEvent),
    );
    await waitFor(() =>
      expect(mocks.other.mutateAsync).toHaveBeenCalledWith({
        gameId: catan.id,
        recordingIds: [night.id, rules.id],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Rename Rules' }));
    fireEvent.change(screen.getByLabelText('Recording name'), {
      target: { value: 'How to play' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mocks.other.mutateAsync).toHaveBeenCalledWith({
        gameId: catan.id,
        recordingId: rules.id,
        name: 'How to play',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete Night' }));
    await waitFor(() =>
      expect(mocks.other.mutateAsync).toHaveBeenCalledWith({
        gameId: catan.id,
        recordingId: night.id,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Rename game' }));
    fireEvent.change(screen.getByLabelText('Game name'), {
      target: { value: 'Catan 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mocks.other.mutateAsync).toHaveBeenCalledWith({
        gameId: catan.id,
        name: 'Catan 2',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete game' }));
    await screen.findByRole('heading', { name: 'Narrator' });
  });

  it('uploads files one after another', async () => {
    mocks.access = { create: true, update: true, delete: true };
    mocks.uploadRecording.mutateAsync.mockResolvedValue(undefined);
    const catan = open();
    const a = new File(['a'], 'a.wav', { type: 'audio/wav' });
    const b = new File(['b'], 'b.wav', { type: 'audio/wav' });

    fireEvent.change(screen.getByLabelText('Add recordings'), {
      target: { files: [a, b] },
    });

    await waitFor(() =>
      expect(mocks.uploadRecording.mutateAsync).toHaveBeenCalledTimes(2),
    );
    expect(mocks.uploadRecording.mutateAsync).toHaveBeenNthCalledWith(1, {
      gameId: catan.id,
      file: a,
      durationSeconds: 14,
    });
  });

  it('creates a game', () => {
    mocks.access = { create: true, update: true, delete: true };
    renderPage();

    fireEvent.change(screen.getByLabelText('New game'), {
      target: { value: 'Azul' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add game' }));

    expect(mocks.createGame.mutate).toHaveBeenCalledWith('Azul');
  });

  it('saves a game on the phone and shows it as saved', async () => {
    const store = new Map<string, Response>();
    const cache = {
      put: async (url: string, r: Response) => void store.set(url, r),
      match: async (url: string) => store.get(url),
      delete: async (url: string) => store.delete(url),
    };
    vi.stubGlobal('caches', { open: async () => cache });
    const persist = vi.fn(async () => true);
    vi.stubGlobal('navigator', { ...navigator, storage: { persist } });
    mocks.access = { create: true, update: false, delete: false };
    open();

    fireEvent.click(screen.getByRole('button', { name: 'Save on this phone' }));

    await screen.findByText(/saved on this phone/);
    expect(store.size).toBe(2);
    expect(persist).toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove from this phone' }),
    );
    await screen.findByRole('button', { name: 'Save on this phone' });
    expect(store.size).toBe(0);
  });

  it('offers saving on the phone only to a User who manages the games', () => {
    vi.stubGlobal('caches', { open: vi.fn() });
    open();

    expect(
      screen.queryByRole('button', { name: 'Save on this phone' }),
    ).not.toBeInTheDocument();
  });

  it('offline, shows the games saved on the phone and no managing controls', () => {
    localStorage.setItem(
      'meeple.narrator.downloaded',
      JSON.stringify([createNarratorGameMock()]),
    );
    mocks.games = { data: undefined, isError: true, isLoading: false };
    mocks.access = { create: true, update: true, delete: true };
    renderPage();

    expect(screen.getByText(/No connection/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Catan/ })).toHaveTextContent(
      'On this phone',
    );
    expect(screen.queryByLabelText('New game')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Catan/ }));
    expect(screen.queryByLabelText('Add recordings')).not.toBeInTheDocument();
  });
});
