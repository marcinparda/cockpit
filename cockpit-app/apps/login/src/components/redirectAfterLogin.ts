import { environments, resolveRedirectTarget } from '@cockpit-app/shared-utils';

/** Sends the browser to the allowed `redirect_uri`, or to the Dashboard when it is missing or rejected. */
export function redirectAfterLogin(redirectUri?: string | null): void {
  window.location.replace(
    resolveRedirectTarget(redirectUri ?? null, environments),
  );
}
