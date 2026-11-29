import { z } from 'zod';
import { baseApi } from '@cockpit-app/common-shared-data-access';
import { DASHBOARD_ENDPOINTS } from './endpoints';
import { tilesSchema, type Tile } from './schemas';

export function getTiles(): Promise<Tile[]> {
  return baseApi.getRequest(DASHBOARD_ENDPOINTS.tiles(), tilesSchema);
}

export function setTileFavorite(
  key: string,
  isFavorite: boolean,
): Promise<void> {
  return isFavorite
    ? baseApi.putRequest(DASHBOARD_ENDPOINTS.favorite(key), z.void(), {})
    : baseApi.deleteRequest(DASHBOARD_ENDPOINTS.favorite(key), z.void());
}
