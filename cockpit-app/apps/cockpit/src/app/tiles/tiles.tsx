import { Tile } from '@cockpit-app/cockpit-ui';
import { useSetTileFavorite, useTiles } from '@cockpit-app/cockpit-data-access';
import { Button, toast, Toaster } from '@cockpit-app/shared-react-ui';
import { tileIcon } from './tileIcon';

export default function TilesPage() {
  const { data: tiles, isLoading, isError, refetch } = useTiles();
  const setFavorite = useSetTileFavorite();

  if (isLoading) return null;

  if (isError || !tiles) {
    return (
      <div role="alert" className="space-y-4">
        <p className="text-muted-foreground">Could not load your Tiles.</p>
        <Button variant="outline" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const toggleFavorite = (key: string, name: string, isFavorite: boolean) =>
    setFavorite.mutate(
      { key, isFavorite },
      {
        onError: () =>
          toast.error(
            isFavorite
              ? `Could not add ${name} to favorites`
              : `Could not remove ${name} from favorites`,
          ),
      },
    );

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <Tile
            key={tile.key}
            name={tile.name}
            description={tile.description}
            url={tile.url}
            Icon={tileIcon(tile.icon)}
            isFavorite={tile.is_favorite}
            onToggleFavorite={() =>
              toggleFavorite(tile.key, tile.name, !tile.is_favorite)
            }
          />
        ))}
      </div>
      <Toaster />
    </>
  );
}
