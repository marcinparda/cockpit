import { fetcher } from '@cockpit-app/common-shared-data-access';
import {
  resolveId,
  useOptimisticMutation,
} from '@cockpit-app/shared-react-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { HabitEntrySchema, type HabitEntry } from '../schemas';
import { ENTRIES_ENDPOINTS } from '../endpoints';
import { z } from 'zod';

interface UpsertEntryPayload {
  habitId: string;
  logged_at: string;
  boolean_value?: boolean | null;
  numeric_value?: number | null;
  numeric_unit?: string | null;
  text_value?: string | null;
}

interface DeleteEntryPayload {
  habitId: string;
  entryId: string;
}

/** Every cached entry list a habit's entries can appear in. */
const entryKeys = ({ habitId }: { habitId: string }) => [
  ['habits', 'entries'],
  ['habit', habitId, 'entries'],
];

/**
 * ['habits'] covers the list (streak badges); ['habit', id] covers detail
 * and streak. Streaks are derived server-side, so they refresh on settle.
 */
const derivedKeys = ({ habitId }: { habitId: string }) => [
  ['habits'],
  ['habit', habitId],
];

/** The server replaces every value of the day's entry on upsert. */
function upsertEntryInList(
  old: HabitEntry[] | undefined,
  { habitId, ...values }: UpsertEntryPayload,
  tempId: string,
): HabitEntry[] | undefined {
  if (!old) return old;
  const existing = old.find(
    (e) => e.habit_id === habitId && e.logged_at === values.logged_at,
  );
  const entry: HabitEntry = {
    id: existing?.id ?? tempId,
    habit_id: habitId,
    user_id: existing?.user_id ?? '',
    logged_at: values.logged_at,
    boolean_value: values.boolean_value ?? null,
    numeric_value: values.numeric_value ?? null,
    numeric_unit: values.numeric_unit ?? null,
    text_value: values.text_value ?? null,
  };
  return existing
    ? old.map((e) => (e === existing ? entry : e))
    : [...old, entry];
}

export function useEntryMutations() {
  const upsertEntry = useOptimisticMutation<
    HabitEntry,
    UpsertEntryPayload,
    HabitEntry[]
  >({
    mutationFn: ({ habitId, ...body }) =>
      fetcher({
        url: `${environments.apiUrl}${ENTRIES_ENDPOINTS.UPSERT(resolveId(habitId))}`,
        responseDataSchema: HabitEntrySchema,
        options: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      }),
    queryKeys: entryKeys,
    updater: (old, vars, { tempId }) =>
      upsertEntryInList(old, vars, tempId as string),
    invalidateKeys: derivedKeys,
    errorMessage: 'Could not save check-in',
    create: { realId: (entry) => entry.id },
    // Per habit: rapid toggles apply in order, and a pending habit's entries
    // wait for its create.
    scope: ({ habitId }) => habitId,
  });

  const deleteEntry = useOptimisticMutation<
    undefined,
    DeleteEntryPayload,
    HabitEntry[]
  >({
    mutationFn: ({ habitId, entryId }) =>
      fetcher({
        url: `${environments.apiUrl}${ENTRIES_ENDPOINTS.DELETE_ENTRY(resolveId(habitId), resolveId(entryId))}`,
        responseDataSchema: z.undefined(),
        options: { method: 'DELETE' },
      }),
    queryKeys: entryKeys,
    updater: (old, { entryId }) => old?.filter((e) => e.id !== entryId),
    invalidateKeys: derivedKeys,
    errorMessage: 'Could not clear check-in',
    scope: ({ habitId }) => habitId,
  });

  return { upsertEntry, deleteEntry };
}
