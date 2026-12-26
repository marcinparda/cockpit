import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Mat } from '@cockpit-app/meeple-ui';

/** Every screen lies on the play mat: no header, bottom navigation, User menu or theme toggle. */
export default function AppLayout() {
  return (
    <Mat>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <Outlet />
      </Suspense>
    </Mat>
  );
}
