import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { UserInfoResponse } from '@cockpit-app/api-types';
import { logoutAndRedirect } from '@cockpit-app/common-shared-data-access';
import { useUser } from '@cockpit-app/shared-react-data-access';

type MeepleUser = Pick<UserInfoResponse, 'email'>;

interface MeepleGateProps {
  children: (user: MeepleUser) => ReactNode;
}

const REMEMBERED_EMAIL_KEY = 'meeple.user-email';
/** Screens outside a helper: the only places where the login may interrupt. */
const SCREENS_OUTSIDE_HELPERS = ['/', '/settings'];

function rememberedEmail(): string | null {
  return localStorage.getItem(REMEMBERED_EMAIL_KEY);
}

/** `fetcher` throws `HTTP 401: ...` once a refresh failed too: the session is gone. */
function isSessionGone(error: Error | null): boolean {
  return error?.message.startsWith('HTTP 401') ?? false;
}

/**
 * Like `RequireUser`, but a helper in use is never interrupted: a missing network or an
 * expired session lets the User carry on with the email remembered from the last visit, and
 * the login is checked again (and sends to Login) only on a screen outside a helper.
 */
export function MeepleGate({ children }: MeepleGateProps) {
  const { data, error, isLoading, refetch } = useUser({
    withRedirect: false,
    options: { retry: false },
  });
  const { pathname } = useLocation();
  const outsideHelper = SCREENS_OUTSIDE_HELPERS.includes(pathname);
  const sessionGone = isSessionGone(error);
  const email = data?.email ?? rememberedEmail();
  // Without a remembered User there is nothing to carry on with, wherever they are.
  const mustLogIn = sessionGone && (outsideHelper || !email);

  useEffect(() => {
    if (data) localStorage.setItem(REMEMBERED_EMAIL_KEY, data.email);
  }, [data]);

  useEffect(() => {
    if (mustLogIn) void logoutAndRedirect();
  }, [mustLogIn]);

  useEffect(() => {
    if (!outsideHelper) return;
    const check = () => void refetch();
    check();
    window.addEventListener('online', check);
    return () => window.removeEventListener('online', check);
  }, [outsideHelper, refetch]);

  if (isLoading || mustLogIn) return null;
  if (email) return <>{children({ email })}</>;
  return (
    <p className="text-muted-foreground p-6">
      You are offline. Open Meeple once with a network to use it offline.
    </p>
  );
}
