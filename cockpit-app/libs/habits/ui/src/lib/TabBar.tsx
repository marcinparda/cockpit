import { cn } from '@cockpit-app/shared-utils';

export interface TabBarItem<T extends string> {
  id: T;
  label: string;
}

interface TabBarProps<T extends string> {
  tabs: readonly TabBarItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

/** Full-width underline tabs; the caller renders the active panel. */
export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: TabBarProps<T>) {
  return (
    <div role="tablist" className={cn('flex border-b', className)}>
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'focus-visible:ring-ring -mb-px flex-1 border-b-2 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
              active
                ? 'border-primary text-foreground'
                : 'text-muted-foreground hover:text-foreground border-transparent',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
