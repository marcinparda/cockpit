import { Card, CardContent, Skeleton } from '@cockpit-app/shared-react-ui';

/** A placeholder shaped like a Tile, shown while the Tiles load. */
export function TileSkeleton() {
  return (
    <Card aria-hidden="true" className="bg-background h-[175px] w-full">
      <CardContent className="py-6">
        <div className="flex gap-5">
          <Skeleton className="h-10 w-10 shrink-0" />
          <div className="flex flex-1 flex-col gap-2 pt-2 pr-8">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
