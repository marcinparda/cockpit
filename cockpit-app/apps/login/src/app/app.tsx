import { useEffect, useState } from 'react';
import { isLoggedIn } from '@cockpit-app/common-shared-data-access';
import LoginPage from './login/page';
import MagicLinkPage from './magic-link/page';
import { environments, resolveRedirectTarget } from '@cockpit-app/shared-utils';

/**
 * Main App component for Login app. Handles manual routing and authentication redirect.
 */
export function App() {
  const [shouldRenderLogin, setShouldRenderLogin] = useState(false);
  const isMagicLinkPage = window.location.pathname === '/magic-link';

  useEffect(() => {
    if (isMagicLinkPage) return;
    isLoggedIn(false)
      .then((loggedIn) => {
        if (loggedIn) {
          window.location.replace(
            resolveRedirectTarget(
              new URLSearchParams(window.location.search).get('redirect_uri'),
              environments,
            ),
          );
          return;
        } else {
          setShouldRenderLogin(true);
        }
      })
      .catch(() => {
        setShouldRenderLogin(true);
      });
  }, [isMagicLinkPage]);

  if (isMagicLinkPage) return <MagicLinkPage />;
  if (!shouldRenderLogin) return null;
  return <LoginPage />;
}

export default App;
