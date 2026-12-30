import type { NarratorGame, NarratorRecording } from '../schemas';

export function createNarratorRecordingMock(
  overrides: Partial<NarratorRecording> = {},
): NarratorRecording {
  return {
    id: crypto.randomUUID(),
    name: 'Rules',
    size_bytes: 1,
    content_type: 'audio/wav',
    duration_seconds: 14,
    ...overrides,
  };
}

/** A game with two recordings, "Rules" then "Night". */
export function createNarratorGameMock(
  overrides: Partial<NarratorGame> = {},
): NarratorGame {
  return {
    id: crypto.randomUUID(),
    name: 'Catan',
    recordings: [
      createNarratorRecordingMock({ name: 'Rules' }),
      createNarratorRecordingMock({ name: 'Night' }),
    ],
    ...overrides,
  };
}
