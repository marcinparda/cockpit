import type { Page, Route } from '@playwright/test';
import { AUTH_API_ROUTES } from './endpoints';

const SESSIONS = AUTH_API_ROUTES.sessions();

/** Where a signed-in journey lands: an allowed `redirect_uri` (dev: http on localhost), served by a stub. */
export const REDIRECT_URI = 'http://localhost:4399/after-login';

type Json = Record<string, unknown>;

/** The API is another origin than Login, so every faked response needs the CORS headers the real API sends. */
const CORS = {
  'access-control-allow-origin': 'http://localhost:4202',
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

async function fulfillJson(
  route: Route,
  status: number,
  json: Json,
): Promise<void> {
  if (route.request().method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: CORS });
  }
  return route.fulfill({ status, json, headers: CORS });
}

/**
 * Fakes the API for a magic link journey: the Login App is real, every API call is intercepted.
 * `answers` maps an endpoint to what it returns; the session probe and the refresh answer like the API does for a logged-out browser (401, and 400 for the missing refresh cookie).
 */
export async function mockApi(
  page: Page,
  answers: Partial<
    Record<
      'preview' | 'redeem' | 'redeem-code' | 'request',
      (call: number, body: Json) => { status: number; body: Json }
    >
  >,
): Promise<{ calls: Record<string, Json[]> }> {
  const calls: Record<string, Json[]> = {};

  await page.route(`${SESSIONS}/magic-link/availability`, (route) =>
    fulfillJson(route, 200, { available: true }),
  );
  await page.route(`${SESSIONS}/me`, (route) =>
    fulfillJson(route, 401, { detail: 'Not authenticated' }),
  );
  await page.route(AUTH_API_ROUTES.refresh(), (route) =>
    fulfillJson(route, 400, { detail: 'Refresh token required in cookie' }),
  );

  for (const [name, answer] of Object.entries(answers)) {
    await page.route(`${SESSIONS}/magic-link/${name}`, (route) => {
      if (route.request().method() === 'OPTIONS') {
        return fulfillJson(route, 204, {});
      }
      const body = route.request().postDataJSON() as Json;
      const list = (calls[name] ??= []);
      list.push(body);
      const { status, body: json } = answer(list.length, body);
      return fulfillJson(route, status, json);
    });
  }

  // The page the journey lands on after signing in.
  await page.route('http://localhost:4399/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Landed</h1>' }),
  );

  return { calls };
}
