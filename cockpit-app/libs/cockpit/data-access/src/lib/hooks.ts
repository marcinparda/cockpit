import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getTiles, setTileFavorite } from './api';
import type { Tile } from './schemas';

export const tilesQueryKey = ['dashboard', 'tiles'] as const;

/** Favorite tiles first, each group in catalog order: the order the API returns. */
export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort(
    (a, b) =>
      Number(b.is_favorite) - Number(a.is_favorite) ||
      a.sort_order - b.sort_order,
  );
}

export function useTiles() {
  return useQuery({ queryKey: tilesQueryKey, queryFn: getTiles });
}

/** Sets a Tile's favorite flag optimistically; the cached list rolls back if saving fails. */
export function useSetTileFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, isFavorite }: { key: string; isFavorite: boolean }) =>
      setTileFavorite(key, isFavorite),
    onMutate: async ({ key, isFavorite }) => {
      await queryClient.cancelQueries({ queryKey: tilesQueryKey });
      const previous = queryClient.getQueryData<Tile[]>(tilesQueryKey);
      if (previous) {
        queryClient.setQueryData<Tile[]>(
          tilesQueryKey,
          sortTiles(
            previous.map((t) =>
              t.key === key ? { ...t, is_favorite: isFavorite } : t,
            ),
          ),
        );
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(tilesQueryKey, context.previous);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: tilesQueryKey }),
  });
}
