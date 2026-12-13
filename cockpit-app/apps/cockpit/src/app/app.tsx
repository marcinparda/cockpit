import { AppShell } from '@cockpit-app/shared-react-ui';
import { RequireUser, UserMenu } from '@cockpit-app/shared-react-feature';
import TilesPage from './tiles/TilesPage';

export default function App() {
  return (
    <RequireUser>
      {(user) => (
        <AppShell appName="Dashboard" userArea={<UserMenu user={user} />}>
          <main className="container mx-auto max-w-6xl px-4 py-8 md:py-16">
            <TilesPage />
          </main>
        </AppShell>
      )}
    </RequireUser>
  );
}
