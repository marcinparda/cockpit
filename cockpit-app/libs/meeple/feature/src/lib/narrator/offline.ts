import {
  NarratorGameSchema,
  recordingAudioUrl,
  type NarratorGame,
  type NarratorRecording,
} from '@cockpit-app/meeple-data-access';

/** Where the saved recordings' audio lives (apart from the service worker's own `meeple-` caches). */
const CACHE_NAME = 'narrator-audio';
/** The saved games' lists, so they open without a network. */
const GAMES_KEY = 'meeple.narrator.downloaded';

type FetchAudio = (gameId: string, recordingId: string) => Promise<Response>;

/** Saving games needs the browser's Cache API (secure pages only). */
export function canDownload(): boolean {
  return typeof caches !== 'undefined';
}

/** The games saved on this phone. Storage can be unavailable or hold nonsense: then there are none. */
export function readDownloaded(): NarratorGame[] {
  try {
    const stored = NarratorGameSchema.array().safeParse(
      JSON.parse(localStorage.getItem(GAMES_KEY) ?? '[]'),
    );
    return stored.success ? stored.data : [];
  } catch {
    return [];
  }
}

function writeDownloaded(games: NarratorGame[]): void {
  try {
    localStorage.setItem(GAMES_KEY, JSON.stringify(games));
  } catch {
    // Nothing to keep them in.
  }
}

/**
 * Asks the browser to keep this site's storage until the User clears it, so it does not
 * evict saved games when the phone runs low on space. A refusal changes nothing else.
 */
async function keepForever(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // The browser decides; the games are saved either way.
  }
}

/** Saves every recording of a game and the game itself; nothing stays half saved when one fails. */
export async function downloadGame(
  game: NarratorGame,
  fetchAudio: FetchAudio,
): Promise<NarratorGame[]> {
  await keepForever();
  const cache = await caches.open(CACHE_NAME);
  try {
    for (const recording of game.recordings) {
      const response = await fetchAudio(game.id, recording.id);
      await cache.put(recordingAudioUrl(game.id, recording.id), response);
    }
  } catch (error) {
    await forget(cache, game);
    throw error;
  }
  const saved = [...readDownloaded().filter((g) => g.id !== game.id), game];
  writeDownloaded(saved);
  return saved;
}

async function forget(cache: Cache, game: NarratorGame): Promise<void> {
  await Promise.all(
    game.recordings.map((r) => cache.delete(recordingAudioUrl(game.id, r.id))),
  );
}

/** Removes a saved game and its audio from the phone. */
export async function removeDownload(
  game: NarratorGame,
): Promise<NarratorGame[]> {
  await forget(await caches.open(CACHE_NAME), game);
  const saved = readDownloaded().filter((g) => g.id !== game.id);
  writeDownloaded(saved);
  return saved;
}

/** The audio of a recording: from the phone when it is saved there, else from the API. */
export async function loadAudio(
  gameId: string,
  recording: NarratorRecording,
  fetchAudio: FetchAudio,
): Promise<Blob> {
  if (canDownload()) {
    const saved = await (
      await caches.open(CACHE_NAME)
    ).match(recordingAudioUrl(gameId, recording.id));
    if (saved) return saved.blob();
  }
  return (await fetchAudio(gameId, recording.id)).blob();
}
