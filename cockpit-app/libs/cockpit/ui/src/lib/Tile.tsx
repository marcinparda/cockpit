import {
  Button,
  Card,
  CardTitle,
  CardContent,
  CardDescription,
} from '@cockpit-app/shared-react-ui';
import { LucideProps, Star } from 'lucide-react';
import { ForwardRefExoticComponent, MouseEvent, RefAttributes } from 'react';

interface TileProps {
  name: string;
  description: string;
  url: string;
  Icon: ForwardRefExoticComponent<
    Omit<LucideProps, 'ref'> & RefAttributes<SVGSVGElement>
  >;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}

/** A Dashboard Tile: a card linking to an App or service, with a favorite star. */
export function Tile({
  name,
  description,
  url,
  Icon,
  isFavorite,
  onToggleFavorite,
}: TileProps) {
  const handleStarClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onToggleFavorite();
  };

  return (
    <div className="relative">
      <a href={url} target="_blank" rel="noopener noreferrer">
        <Card className="bg-background hover:bg-muted h-[175px] w-full cursor-pointer transition-all">
          <CardContent className="py-6">
            <div className="flex gap-5">
              <Icon className="h-10 w-10 shrink-0" />
              <div className="flex-1 pt-2 pr-8">
                <CardTitle className="pb-2">{name}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </div>
            </div>
          </CardContent>
        </Card>
      </a>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute top-2 right-2"
        aria-pressed={isFavorite}
        aria-label={
          isFavorite
            ? `Remove ${name} from favorites`
            : `Add ${name} to favorites`
        }
        onClick={handleStarClick}
      >
        <Star
          aria-hidden="true"
          className={isFavorite ? 'fill-current text-yellow-500' : ''}
        />
      </Button>
    </div>
  );
}
