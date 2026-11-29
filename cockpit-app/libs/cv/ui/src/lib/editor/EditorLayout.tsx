import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Panel, Group, Separator } from 'react-resizable-panels';
import { GripVertical } from 'lucide-react';
import {
  TabBar,
  TabPanel,
  type TabBarItem,
} from '@cockpit-app/shared-react-ui';
import { TOUCH_TABS_CLASS } from '../touch';

export interface EditorLayoutProps {
  editor: ReactNode;
  preview: ReactNode;
}

type View = 'edit' | 'preview';

const VIEWS: readonly TabBarItem<View>[] = [
  { id: 'edit', label: 'Edit' },
  { id: 'preview', label: 'Preview' },
];

/** Tailwind's `md` breakpoint, where the App shell switches to desktop too. */
const DESKTOP_QUERY = '(min-width: 768px)';

function subscribeToDesktop(onChange: () => void) {
  const query = window.matchMedia?.(DESKTOP_QUERY);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/** Desktop unless the browser can tell otherwise. */
function isDesktop() {
  return window.matchMedia?.(DESKTOP_QUERY).matches ?? true;
}

/**
 * Editor and preview of the CV: resizable panels side by side on a desktop,
 * Edit and Preview tabs on a phone. On a phone both views stay mounted, so
 * switching keeps the open section and the print target.
 */
export function EditorLayout({ editor, preview }: EditorLayoutProps) {
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop);
  const [view, setView] = useState<View>('edit');

  if (desktop) {
    return (
      <Group orientation="horizontal">
        <Panel defaultSize={50} minSize={30} className="print:hidden">
          {editor}
        </Panel>
        <Separator className="group bg-border hover:bg-primary/40 relative w-2 transition-colors print:hidden">
          <div className="bg-muted absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full p-1 opacity-0 transition-opacity group-hover:opacity-100">
            <GripVertical className="text-muted-foreground h-4 w-4" />
          </div>
        </Separator>
        <Panel defaultSize={50} minSize={30} className="print:w-full">
          {preview}
        </Panel>
      </Group>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <TabBar
        idBase="cv-view"
        tabs={VIEWS}
        value={view}
        onChange={setView}
        className={`print:hidden ${TOUCH_TABS_CLASS}`}
      />
      <TabPanel idBase="cv-view" value={view} className="min-h-0 flex-1">
        <div hidden={view !== 'edit'} className="h-full print:hidden">
          {editor}
        </div>
        {/* Inline display:none, not the hidden attribute: preflight's
            [hidden] rule is !important in the base layer and would beat
            print:block!, so browser print from Edit would come out blank. */}
        <div
          style={view === 'preview' ? undefined : { display: 'none' }}
          className="h-full print:block!"
        >
          {preview}
        </div>
      </TabPanel>
    </div>
  );
}
