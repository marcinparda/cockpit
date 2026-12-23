import { Tile, TileSkeleton } from '@cockpit-app/cockpit-ui';
import {
  useSetTileFavorite,
  useTiles,
  type Tile as TileData,
} from '@cockpit-app/cockpit-data-access';
import { Button, toast, Toaster } from '@cockpit-app/shared-react-ui';
import { tileIcon } from './tileIcon';

export default function TilesPage() {
  const { data: tiles, isLoading, refetch } = useTiles();
  const setFavorite = useSetTileFavorite();

  const subtitle = isLoading
    ? 'Loading your apps…'
    : 'All Cockpit apps you have access to.';
  const header = (
    <div className="mb-8 flex flex-col gap-2">
      <h1 className="text-3xl font-bold tracking-tight">Apps</h1>
      <p role="status" className="text-muted-foreground">
        {subtitle}
      </p>
    </div>
  );

  if (isLoading) {
    return (
      <>
        {header}
        <div
          aria-busy="true"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <TileSkeleton key={i} />
          ))}
        </div>
      </>
    );
  }

  // Only a failed first load shows the error: a failed background refetch keeps the cached grid.
  if (!tiles) {
    return (
      <>
        {header}
        <div role="alert" className="flex flex-col gap-4">
          <p className="text-muted-foreground">Could not load your apps.</p>
          <Button variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </>
    );
  }

  const toggleFavorite = (tile: TileData) => {
    const makeFavorite = !tile.is_favorite;
    setFavorite.mutate(
      { key: tile.key, isFavorite: makeFavorite },
      {
        onError: () =>
          toast.error(
            makeFavorite
              ? `Could not add ${tile.name} to favorites`
              : `Could not remove ${tile.name} from favorites`,
          ),
      },
    );
  };

  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <Tile
            key={tile.key}
            name={tile.name}
            description={tile.description}
            url={tile.url}
            Icon={tileIcon(tile.icon)}
            isFavorite={tile.is_favorite}
            onToggleFavorite={() => toggleFavorite(tile)}
          />
        ))}
      </div>
      <Toaster />
    </>
  );
}
