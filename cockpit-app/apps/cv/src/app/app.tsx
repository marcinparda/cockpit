import { useUser } from '@cockpit-app/shared-react-data-access';
import { UserMenu } from '@cockpit-app/shared-react-feature';
import { AppShell } from '@cockpit-app/shared-react-ui';
import { CVEditor } from '@cockpit-app/cv-feature';
import { AppSkeleton } from './skeleton';

/** Where anonymous visitors go: the clean public CV, no App shell. */
const PUBLIC_CV_URL = 'https://parda.me/cv.pdf';

export default function App() {
  // No RequireUser: without a session the visitor gets the public CV, not Login.
  const {
    isLoading,
    data: user,
    isError,
  } = useUser({
    withRedirect: false,
    options: {
      retry: false,
    },
  });

  if (isLoading) {
    return <AppSkeleton />;
  }

  if (isError || !user) {
    window.location.href = PUBLIC_CV_URL;
    return <AppSkeleton />;
  }

  return (
    <AppShell appName="CV" userArea={<UserMenu user={user} />} fillViewport>
      <CVEditor />
    </AppShell>
  );
}
