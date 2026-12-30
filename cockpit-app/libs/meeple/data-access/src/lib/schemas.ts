import { z } from 'zod';
import type {
  NarratorGameResponse,
  NarratorRecordingResponse,
} from '@cockpit-app/api-types';

const NarratorRecordingSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  size_bytes: z.number().int(),
  content_type: z.string(),
  /** Seconds, as the uploading browser measured them; null when it could not. */
  duration_seconds: z.number().nullable(),
}) satisfies z.ZodType<NarratorRecordingResponse>;

export const NarratorGameSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  /** In play order. */
  recordings: z.array(NarratorRecordingSchema),
}) satisfies z.ZodType<NarratorGameResponse>;

export type NarratorRecording = NarratorRecordingResponse;
export type NarratorGame = NarratorGameResponse;
