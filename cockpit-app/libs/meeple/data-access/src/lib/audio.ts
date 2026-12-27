import { environments } from '@cockpit-app/shared-utils';
import { NARRATOR_ENDPOINTS } from './endpoints';

/** The audio of one recording, with the session's cookie (the API is on another origin). */
export async function fetchRecordingAudio(
  gameId: string,
  recordingId: string,
): Promise<Response> {
  // eslint-disable-next-line @nx/workspace-no-raw-fetch -- audio is a binary body, which the JSON fetcher can't read.
  const response = await fetch(
    `${environments.apiUrl}${NARRATOR_ENDPOINTS.AUDIO(gameId, recordingId)}`,
    { credentials: 'include' },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

/** The URL a downloaded recording is saved under, so it can be found offline. */
export function recordingAudioUrl(gameId: string, recordingId: string): string {
  return `${environments.apiUrl}${NARRATOR_ENDPOINTS.AUDIO(gameId, recordingId)}`;
}
