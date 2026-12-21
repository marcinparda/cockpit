import { baseApi } from '@cockpit-app/common-shared-data-access';
import { SETTINGS_ENDPOINTS } from './endpoints';
import { VapidPublicKeySchema } from './schemas';

const FETCH_FAILED_MESSAGE = 'Failed to fetch VAPID public key';

/**
 * VAPID public key the browser needs to subscribe to Web Push.
 *
 * Settings shows the thrown message as-is, so every failure maps to one fixed
 * message. `withRedirect: false`: an expired session gets one token refresh,
 * but never a logout.
 */
export async function fetchVapidPublicKey(): Promise<string> {
  try {
    const { public_key } = await baseApi.getRequest(
      SETTINGS_ENDPOINTS.VAPID_PUBLIC_KEY,
      VapidPublicKeySchema,
      false,
    );
    return public_key;
  } catch (error) {
    console.error('[VAPID] public key request failed', error);
    throw new Error(FETCH_FAILED_MESSAGE);
  }
}
