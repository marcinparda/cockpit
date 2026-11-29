import type { ReactNode } from 'react';

/** Small header button grown to a 44px tap target below md. */
export const TOUCH_BUTTON = 'h-11 md:h-8';

export interface PanelHeaderProps {
  title: string;
  /** Controls next to the title, e.g. the preset picker. */
  titleAddon?: ReactNode;
  /** Right-aligned actions. */
  actions?: ReactNode;
}

/** Sticky title bar at the top of an editor panel. */
export function PanelHeader({ title, titleAddon, actions }: PanelHeaderProps) {
  return (
    <div className="border-border bg-background sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 md:px-6 md:py-4">
      <div className="flex min-w-0 items-center gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {titleAddon}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
