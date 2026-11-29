import { z } from 'zod';
import type { TileResponse } from '@cockpit-app/api-types';

export const tileSchema = z
  .object({
    key: z.string(),
    name: z.string(),
    description: z.string(),
    icon: z.string(),
    url: z.string(),
    sort_order: z.number(),
    is_favorite: z.boolean(),
  })
  .transform((data) => data as TileResponse);

export const tilesSchema = z.array(tileSchema);

export type Tile = TileResponse;
