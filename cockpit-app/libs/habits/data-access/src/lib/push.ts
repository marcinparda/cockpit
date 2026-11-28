import { environments } from '@cockpit-app/shared-utils';
import { SETTINGS_ENDPOINTS } from './endpoints';
import { VapidPublicKeySchema } from './schemas';

const FETCH_FAILED_MESSAGE = 'Failed to fetch VAPID public key';

/**
 * VAPID public key the browser needs to subscribe to Web Push.
 *
 * Plain `fetch` instead of `fetcher`: Settings shows the thrown message as-is,
 * so every failure maps to one fixed message and a 401 never triggers a logout.
 */
export async function fetchVapidPublicKey(): Promise<string> {
  const response = await fetch(
    `${environments.apiUrl}${SETTINGS_ENDPOINTS.VAPID_PUBLIC_KEY}`,
    { credentials: 'include' },
  );
  if (!response.ok) {
    throw new Error(FETCH_FAILED_MESSAGE);
  }
  const parsed = VapidPublicKeySchema.safeParse(await response.json());
  if (!parsed.success) {
    console.error('[ZOD ERROR] VAPID public key response', parsed.error);
    throw new Error(FETCH_FAILED_MESSAGE);
  }
  return parsed.data.public_key;
}
