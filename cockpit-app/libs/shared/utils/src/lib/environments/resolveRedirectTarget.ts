import { mode } from './consts';
import type { Environments } from './environments';

const PRODUCTION_DOMAIN = 'parda.me';

function isAllowed(url: URL, env: Environments): boolean {
  if (url.username !== '' || url.password !== '') return false;

  if (env.mode === mode.production) {
    return (
      url.protocol === 'https:' &&
      (url.hostname === PRODUCTION_DOMAIN ||
        url.hostname.endsWith(`.${PRODUCTION_DOMAIN}`))
    );
  }
  return url.protocol === 'http:' && url.hostname === 'localhost';
}

/**
 * Turns a raw `redirect_uri` value into the URL Login should send the user to.
 * Returns the value as given when it is an allowed absolute URL, otherwise
 * `env.cockpitUrl`. Rejected values fall back silently.
 */
export function resolveRedirectTarget(
  raw: string | null,
  env: Environments,
): string {
  if (!raw) return env.cockpitUrl;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return env.cockpitUrl;
  }
  return isAllowed(url, env) ? raw : env.cockpitUrl;
}
