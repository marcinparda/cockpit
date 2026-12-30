import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NarratorGame } from '@cockpit-app/meeple-data-access';
import {
  canDownload,
  downloadGame,
  loadAudio,
  readDownloaded,
  removeDownload,
} from './offline';

const game: NarratorGame = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Catan',
  recordings: [
    {
      id: '21111111-1111-4111-8111-111111111111',
      name: 'Rules',
      size_bytes: 1,
      content_type: 'audio/wav',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Night',
      size_bytes: 1,
      content_type: 'audio/wav',
    },
  ],
};

/** A blob's text through FileReader: jsdom's Blob has no `text()` on every Node version. */
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function installFakeCaches() {
  const store = new Map<string, Response>();
  const cache = {
    put: async (url: string, response: Response) =>
      void store.set(url, response),
    match: async (url: string) => store.get(url),
    delete: async (url: string) => store.delete(url),
  };
  vi.stubGlobal('caches', { open: async () => cache });
  return store;
}

const audio = () => Promise.resolve(new Response('sound'));

describe('offline games', () => {
  let store: Map<string, Response>;
  beforeEach(() => {
    localStorage.clear();
    store = installFakeCaches();
  });

  it('saves every recording and the game, then plays from the phone', async () => {
    const fetchAudio = vi.fn(audio);

    const saved = await downloadGame(game, fetchAudio);

    expect(saved).toEqual([game]);
    expect(readDownloaded()).toEqual([game]);
    expect(store.size).toBe(2);
    fetchAudio.mockRejectedValue(new Error('offline'));
    const blob = await loadAudio(game.id, game.recordings[0], fetchAudio);
    expect(await readText(blob)).toBe('sound');
  });

  it('keeps nothing when one recording fails', async () => {
    const fetchAudio = vi
      .fn<(g: string, r: string) => Promise<Response>>()
      .mockResolvedValueOnce(new Response('sound'))
      .mockRejectedValueOnce(new Error('HTTP 500'));

    await expect(downloadGame(game, fetchAudio)).rejects.toThrow('HTTP 500');

    expect(store.size).toBe(0);
    expect(readDownloaded()).toEqual([]);
  });

  it('removes a saved game and its audio', async () => {
    await downloadGame(game, audio);

    const saved = await removeDownload(game);

    expect(saved).toEqual([]);
    expect(store.size).toBe(0);
  });

  it('loads from the API when the recording is not saved', async () => {
    const blob = await loadAudio(game.id, game.recordings[1], audio);

    expect(await readText(blob)).toBe('sound');
  });

  it('works without the Cache API and with broken storage', async () => {
    vi.stubGlobal('caches', undefined);
    localStorage.setItem('meeple.narrator.downloaded', '{nonsense');

    expect(canDownload()).toBe(false);
    expect(readDownloaded()).toEqual([]);
    expect(
      await readText(await loadAudio(game.id, game.recordings[0], audio)),
    ).toBe('sound');
    localStorage.setItem('meeple.narrator.downloaded', '"text"');
    expect(readDownloaded()).toEqual([]);
  });
});
