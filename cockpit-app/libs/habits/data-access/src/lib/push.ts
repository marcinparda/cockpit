import { fetcher } from '@cockpit-app/common-shared-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { SETTINGS_ENDPOINTS } from './endpoints';
import { VapidPublicKeySchema } from './schemas';

/** VAPID public key the browser needs to subscribe to Web Push. */
export async function fetchVapidPublicKey(): Promise<string> {
  const { public_key } = await fetcher({
    url: `${environments.apiUrl}${SETTINGS_ENDPOINTS.VAPID_PUBLIC_KEY}`,
    responseDataSchema: VapidPublicKeySchema,
  });
  return public_key;
}
