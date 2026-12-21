import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@cockpit-app/shared-utils';

export interface TabBarItem<T extends string> {
  id: T;
  label: string;
}

interface TabBarProps<T extends string> {
  /** Prefix for the tab and panel ids; pass the same value to `TabPanel`. */
  idBase: string;
  tabs: readonly TabBarItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

const tabId = (idBase: string, id: string) => `${idBase}-tab-${id}`;
const panelId = (idBase: string) => `${idBase}-panel`;

/**
 * Full-width underline tabs. Arrow keys, Home and End move focus and select
 * (automatic activation); only the active tab is in the Tab order. The caller
 * renders the active panel inside `TabPanel`.
 */
export function TabBar<T extends string>({
  idBase,
  tabs,
  value,
  onChange,
  className,
}: TabBarProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);

  function select(index: number) {
    const tab = tabs[(index + tabs.length) % tabs.length];
    onChange(tab.id);
    listRef.current
      ?.querySelector<HTMLElement>(`#${CSS.escape(tabId(idBase, tab.id))}`)
      ?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = tabs.findIndex((tab) => tab.id === value);
    const target = {
      ArrowRight: current + 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(target);
  }

  return (
    // Arrow keys bubble from the focused tab; the tablist itself is not a tab stop.
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus
    <div
      ref={listRef}
      role="tablist"
      onKeyDown={handleKeyDown}
      className={cn('flex border-b', className)}
    >
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            id={tabId(idBase, tab.id)}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={active ? panelId(idBase) : undefined}
            tabIndex={active ? 0 : -1}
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

interface TabPanelProps<T extends string> {
  idBase: string;
  /** The active tab, whose label names the panel. */
  value: T;
  className?: string;
  children: ReactNode;
}

/** The panel for `TabBar`'s active tab. */
export function TabPanel<T extends string>({
  idBase,
  value,
  className,
  children,
}: TabPanelProps<T>) {
  return (
    <div
      role="tabpanel"
      id={panelId(idBase)}
      aria-labelledby={tabId(idBase, value)}
      className={className}
    >
      {children}
    </div>
  );
}
