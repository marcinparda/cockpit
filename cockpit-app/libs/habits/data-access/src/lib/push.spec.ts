import { describe, it, expect, vi, afterEach } from 'vitest';
import { environments } from '@cockpit-app/shared-utils';
import { fetchVapidPublicKey } from './push';

function mockResponse(body: unknown, init: { status?: number } = {}) {
  const status = init.status ?? 200;
  return {
    ok: status < 400,
    status,
    statusText: '',
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(''),
  } as Response;
}

describe('fetchVapidPublicKey', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the public key, sending cookies', async () => {
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValue(mockResponse({ public_key: 'vapid_key' }));

    await expect(fetchVapidPublicKey()).resolves.toBe('vapid_key');
    expect(fetchSpy).toHaveBeenCalledWith(
      `${environments.apiUrl}/api/v1/habits/settings/vapid-public-key`,
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('rejects a response without a public key with the user-facing message', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(mockResponse({}));
    await expect(fetchVapidPublicKey()).rejects.toThrow(
      /^Failed to fetch VAPID public key$/,
    );
  });

  it('rejects an error status with the user-facing message, without retrying', async () => {
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValue(mockResponse(null, { status: 401 }));
    await expect(fetchVapidPublicKey()).rejects.toThrow(
      /^Failed to fetch VAPID public key$/,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
