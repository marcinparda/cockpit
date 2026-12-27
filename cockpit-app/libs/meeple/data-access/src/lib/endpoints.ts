const GAMES = '/api/v1/meeple/narrator/games';

export const NARRATOR_ENDPOINTS = {
  GAMES,
  GAME: (gameId: string) => `${GAMES}/${gameId}`,
  ORDER: (gameId: string) => `${GAMES}/${gameId}/order`,
  RECORDINGS: (gameId: string) => `${GAMES}/${gameId}/recordings`,
  RECORDING: (gameId: string, recordingId: string) =>
    `${GAMES}/${gameId}/recordings/${recordingId}`,
  AUDIO: (gameId: string, recordingId: string) =>
    `${GAMES}/${gameId}/recordings/${recordingId}/audio`,
} as const;
