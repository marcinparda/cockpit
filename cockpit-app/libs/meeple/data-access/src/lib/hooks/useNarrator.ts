import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { fetcher } from '@cockpit-app/common-shared-data-access';
import {
  queryKeys,
  useHasPermission,
} from '@cockpit-app/shared-react-data-access';
import { environments } from '@cockpit-app/shared-utils';
import type {
  NarratorNameChange,
  NarratorRecordingOrder,
} from '@cockpit-app/api-types';
import { NARRATOR_ENDPOINTS } from '../endpoints';
import { NarratorGameSchema, type NarratorGame } from '../schemas';

const url = (path: string) => `${environments.apiUrl}${path}`;
const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const NothingSchema = z.undefined();

/**
 * The games, for any logged-in User. Tried even when the browser says it is offline, so a
 * failure (and not a paused query) lets the screen fall back to the downloaded games.
 */
export function useNarratorGames() {
  return useQuery<NarratorGame[]>({
    queryKey: queryKeys.meeple.narratorGames(),
    queryFn: () =>
      fetcher({
        url: url(NARRATOR_ENDPOINTS.GAMES),
        responseDataSchema: NarratorGameSchema.array(),
        withRedirect: false,
      }),
    networkMode: 'always',
    retry: false,
  });
}

/** What the User may change, one flag per action of the `meeple` Permission. */
export function useNarratorAccess() {
  return {
    create: useHasPermission('meeple', 'create').hasPermission,
    update: useHasPermission('meeple', 'update').hasPermission,
    delete: useHasPermission('meeple', 'delete').hasPermission,
  };
}

/** The changes of the games and recordings; each refreshes the list. */
export function useNarratorMutations() {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.meeple.narratorGames(),
    });

  return {
    createGame: useMutation({
      mutationFn: (name: string) =>
        fetcher({
          url: url(NARRATOR_ENDPOINTS.GAMES),
          responseDataSchema: NarratorGameSchema,
          options: json('POST', { name } satisfies NarratorNameChange),
          withRedirect: false,
        }),
      onSuccess: refresh,
    }),
    renameGame: useMutation({
      mutationFn: ({ gameId, name }: { gameId: string; name: string }) =>
        fetcher({
          url: url(NARRATOR_ENDPOINTS.GAME(gameId)),
          responseDataSchema: NarratorGameSchema,
          options: json('PATCH', { name } satisfies NarratorNameChange),
          withRedirect: false,
        }),
      onSuccess: refresh,
    }),
    deleteGame: useMutation({
      mutationFn: (gameId: string) =>
        fetcher({
          url: url(NARRATOR_ENDPOINTS.GAME(gameId)),
          responseDataSchema: NothingSchema,
          options: { method: 'DELETE' },
          withRedirect: false,
        }),
      onSuccess: refresh,
    }),
    uploadRecording: useMutation({
      mutationFn: ({ gameId, file }: { gameId: string; file: File }) => {
        const body = new FormData();
        body.append('file', file);
        return fetcher({
          url: url(NARRATOR_ENDPOINTS.RECORDINGS(gameId)),
          responseDataSchema: NarratorGameSchema,
          options: { method: 'POST', body },
          withRedirect: false,
        });
      },
      onSuccess: refresh,
    }),
    renameRecording: useMutation({
      mutationFn: ({
        gameId,
        recordingId,
        name,
      }: {
        gameId: string;
        recordingId: string;
        name: string;
      }) =>
        fetcher({
          url: url(NARRATOR_ENDPOINTS.RECORDING(gameId, recordingId)),
          responseDataSchema: NarratorGameSchema,
          options: json('PATCH', { name } satisfies NarratorNameChange),
          withRedirect: false,
        }),
      onSuccess: refresh,
    }),
    reorderRecordings: useMutation({
      mutationFn: ({
        gameId,
        recordingIds,
      }: {
        gameId: string;
        recordingIds: string[];
      }) =>
        fetcher({
          url: url(NARRATOR_ENDPOINTS.ORDER(gameId)),
          responseDataSchema: NarratorGameSchema,
          options: json('PUT', {
            recording_ids: recordingIds,
          } satisfies NarratorRecordingOrder),
          withRedirect: false,
        }),
      onSuccess: refresh,
    }),
    deleteRecording: useMutation({
      mutationFn: ({
        gameId,
        recordingId,
      }: {
        gameId: string;
        recordingId: string;
      }) =>
        fetcher({
          url: url(NARRATOR_ENDPOINTS.RECORDING(gameId, recordingId)),
          responseDataSchema: NothingSchema,
          options: { method: 'DELETE' },
          withRedirect: false,
        }),
      onSuccess: refresh,
    }),
  };
}
