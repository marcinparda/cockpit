import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Mat } from '@cockpit-app/meeple-ui';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';

/** Every screen lies on the play mat: no header, bottom navigation, User menu or theme toggle. */
export default function AppLayout() {
  return (
    <Mat>
      <Suspense fallback={<LoadingFallback />}>
        <Outlet />
      </Suspense>
    </Mat>
  );
}
