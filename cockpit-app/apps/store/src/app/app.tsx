import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@cockpit-app/shared-react-ui';
import { RequireUser, UserMenu } from '@cockpit-app/shared-react-feature';
import { StoreBrowserPage } from '@cockpit-app/store-feature';

export default function App() {
  return (
    <RequireUser>
      {(user) => (
        <AppShell appName="Store" userArea={<UserMenu user={user} />}>
          <main>
            <Routes>
              <Route path="/" element={<StoreBrowserPage />} />
            </Routes>
          </main>
        </AppShell>
      )}
    </RequireUser>
  );
}
