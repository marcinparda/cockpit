import { describe, it, expect, vi, afterEach } from 'vitest';
import { environments } from '@cockpit-app/shared-utils';
import { fetchVapidPublicKey } from './push';

const VAPID_URL = `${environments.apiUrl}/api/v1/habits/settings/vapid-public-key`;
const REFRESH_URL = `${environments.apiUrl}/api/v1/authentication/tokens/refresh`;
const LOGOUT_URL = `${environments.apiUrl}/api/v1/authentication/sessions/logout`;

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

function calledUrls(fetchSpy: { mock: { calls: unknown[][] } }): unknown[] {
  return fetchSpy.mock.calls.map(([url]) => url);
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
      VAPID_URL,
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('rejects a response without a public key with the user-facing message', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(mockResponse({}));
    await expect(fetchVapidPublicKey()).rejects.toThrow(
      /^Failed to fetch VAPID public key$/,
    );
  });

  it('rejects an error status with the user-facing message', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      mockResponse(null, { status: 500 }),
    );
    await expect(fetchVapidPublicKey()).rejects.toThrow(
      /^Failed to fetch VAPID public key$/,
    );
  });

  it('retries once after a token refresh when the session expired', async () => {
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(null, { status: 401 }))
      .mockResolvedValueOnce(mockResponse({ detail: 'refreshed' }))
      .mockResolvedValueOnce(mockResponse({ public_key: 'vapid_key' }));

    await expect(fetchVapidPublicKey()).resolves.toBe('vapid_key');
    expect(calledUrls(fetchSpy)).toEqual([VAPID_URL, REFRESH_URL, VAPID_URL]);
  });

  it('rejects with the user-facing message, without logging out, when the refresh fails', async () => {
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockImplementation((url) =>
        Promise.resolve(
          url === REFRESH_URL
            ? mockResponse(null, { status: 400 })
            : mockResponse(null, { status: 401 }),
        ),
      );

    await expect(fetchVapidPublicKey()).rejects.toThrow(
      /^Failed to fetch VAPID public key$/,
    );
    expect(calledUrls(fetchSpy)).not.toContain(LOGOUT_URL);
  });
});
