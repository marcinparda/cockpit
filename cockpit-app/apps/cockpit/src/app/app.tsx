import { lazy, Suspense } from 'react';
import { AppShell, LoadingFallback } from '@cockpit-app/shared-react-ui';
import { RequireUser, UserMenu } from '@cockpit-app/shared-react-feature';

const TilesPage = lazy(() => import('./tiles/TilesPage'));

export default function App() {
  return (
    <RequireUser>
      {(user) => (
        <AppShell appName="Dashboard" userArea={<UserMenu user={user} />}>
          <main className="container mx-auto max-w-6xl px-4 py-8 md:py-16">
            <Suspense fallback={<LoadingFallback />}>
              <TilesPage />
            </Suspense>
          </main>
        </AppShell>
      )}
    </RequireUser>
  );
}
