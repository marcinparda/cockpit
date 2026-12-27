import { z } from 'zod';

export const NarratorRecordingSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  size_bytes: z.number().int(),
  content_type: z.string(),
});

export const NarratorGameSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  /** In play order. */
  recordings: z.array(NarratorRecordingSchema),
});

export type NarratorRecording = z.infer<typeof NarratorRecordingSchema>;
export type NarratorGame = z.infer<typeof NarratorGameSchema>;
