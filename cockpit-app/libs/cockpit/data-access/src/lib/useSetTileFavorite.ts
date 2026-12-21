import { useMutation, useQueryClient } from '@tanstack/react-query';
import { setTileFavorite } from './api';
import type { Tile } from './schemas';
import { queryKeys } from '@cockpit-app/shared-react-data-access';

const mutationKey = ['dashboard', 'set-tile-favorite'] as const;

/** Favorite tiles first, each group in catalog order: the order the API returns. */
export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort(
    (a, b) =>
      Number(b.is_favorite) - Number(a.is_favorite) ||
      a.sort_order - b.sort_order,
  );
}

function withFavorite(tiles: Tile[], key: string, isFavorite: boolean) {
  return sortTiles(
    tiles.map((t) => (t.key === key ? { ...t, is_favorite: isFavorite } : t)),
  );
}

/**
 * Sets a Tile's favorite flag optimistically. Saves run one at a time, in click order.
 * A failed save reverts only its own Tile, so overlapping toggles keep their own state.
 */
export function useSetTileFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey,
    scope: { id: 'dashboard-tiles' },
    mutationFn: ({ key, isFavorite }: { key: string; isFavorite: boolean }) =>
      setTileFavorite(key, isFavorite),
    onMutate: async ({ key, isFavorite }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.dashboard.tiles(),
      });
      queryClient.setQueryData<Tile[]>(
        queryKeys.dashboard.tiles(),
        (tiles) => tiles && withFavorite(tiles, key, isFavorite),
      );
    },
    onError: (_error, { key, isFavorite }) => {
      queryClient.setQueryData<Tile[]>(
        queryKeys.dashboard.tiles(),
        (tiles) => tiles && withFavorite(tiles, key, !isFavorite),
      );
    },
    // Refetch only after the last pending save: earlier ones would overwrite later optimistic state.
    onSettled: () =>
      queryClient.isMutating({ mutationKey }) === 1
        ? queryClient.invalidateQueries({
            queryKey: queryKeys.dashboard.tiles(),
          })
        : undefined,
  });
}
