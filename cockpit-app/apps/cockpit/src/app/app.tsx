import { AppShell } from '@cockpit-app/shared-react-ui';
import { RequireUser, UserMenu } from '@cockpit-app/shared-react-feature';
import TilesPage from './tiles/TilesPage';

export default function App() {
  return (
    <RequireUser>
      {(user) => (
        <AppShell appName="Dashboard" userArea={<UserMenu user={user} />}>
          <main className="container mx-auto max-w-6xl px-4 py-8 md:py-16">
            <div className="mb-8 space-y-2">
              <h1 className="text-3xl font-bold tracking-tight">Apps</h1>
              <p className="text-muted-foreground">
                All Cockpit apps you have access to.
              </p>
            </div>
            <TilesPage />
          </main>
        </AppShell>
      )}
    </RequireUser>
  );
}
