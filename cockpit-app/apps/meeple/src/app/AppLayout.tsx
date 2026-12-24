import type { UserInfoResponse } from '@cockpit-app/api-types';
import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { AppShell, LoadingFallback } from '@cockpit-app/shared-react-ui';
import { UserMenu } from '@cockpit-app/shared-react-feature';
import { navItems } from './navItems';

interface AppLayoutProps {
  user: Pick<UserInfoResponse, 'email'>;
}

export default function AppLayout({ user }: AppLayoutProps) {
  return (
    <AppShell
      appName="Meeple"
      navItems={navItems}
      userArea={<UserMenu user={user} />}
    >
      <main className="mx-auto w-full max-w-[1920px] p-4">
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>
    </AppShell>
  );
}
