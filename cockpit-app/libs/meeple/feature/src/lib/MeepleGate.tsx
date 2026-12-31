import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { UserInfoResponse } from '@cockpit-app/api-types';
import {
  HttpError,
  logoutAndRedirect,
} from '@cockpit-app/common-shared-data-access';
import { useUser } from '@cockpit-app/shared-react-data-access';

type MeepleUser = Pick<UserInfoResponse, 'email'>;

interface MeepleGateProps {
  children: (user: MeepleUser) => ReactNode;
}

const REMEMBERED_EMAIL_KEY = 'meeple.user-email';
/** Screens outside a helper: the only places where the login may interrupt. */
const SCREENS_OUTSIDE_HELPERS = ['/', '/settings'];

/** Storage can be unavailable (private mode): the gate then just has nothing to remember. */
function rememberedEmail(): string | null {
  try {
    return localStorage.getItem(REMEMBERED_EMAIL_KEY);
  } catch {
    return null;
  }
}

function remember(email: string | null): void {
  try {
    if (email) localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
    else localStorage.removeItem(REMEMBERED_EMAIL_KEY);
  } catch {
    // Nothing to remember it in.
  }
}

/** `fetcher` throws an `HttpError` with status 401 once a refresh failed too: the session is gone. */
function isSessionGone(error: Error | null): boolean {
  return error instanceof HttpError && error.status === 401;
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
    if (data) remember(data.email);
  }, [data]);

  useEffect(() => {
    if (!mustLogIn) return;
    // Forget the User: after a logout or an expired session the next offline visit must not look signed in.
    remember(null);
    void logoutAndRedirect();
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
    <p className="p-6">
      You are offline. Open Meeple once with a network to use it offline.
    </p>
  );
}
