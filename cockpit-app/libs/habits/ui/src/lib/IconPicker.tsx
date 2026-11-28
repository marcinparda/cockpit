import { Button } from '@cockpit-app/shared-react-ui';
import { cn } from '@cockpit-app/shared-utils';
import { HABIT_ICONS } from './icons';

interface IconPickerProps {
  selected: string;
  onSelect: (iconKey: string) => void;
}

export function IconPicker({ selected, onSelect }: IconPickerProps) {
  return (
    <div
      className="flex flex-wrap gap-2 pb-2"
      role="group"
      aria-label="Select habit icon"
    >
      {Object.entries(HABIT_ICONS).map(([key, Icon]) => (
        <Button
          key={key}
          type="button"
          variant="ghost"
          size="icon"
          aria-label={key}
          aria-pressed={selected === key}
          onClick={() => onSelect(key)}
          className={cn(
            'size-10 rounded-lg border-2',
            selected === key
              ? 'border-primary bg-primary/10 hover:bg-primary/15'
              : 'bg-muted border-transparent',
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}
