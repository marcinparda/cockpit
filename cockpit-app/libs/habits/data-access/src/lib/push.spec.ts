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

  it('rejects a response without a public key', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(mockResponse({}));
    await expect(fetchVapidPublicKey()).rejects.toThrow('[ZOD ERROR]');
  });

  it('throws when the API responds with an error', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      mockResponse(null, { status: 500 }),
    );
    await expect(fetchVapidPublicKey()).rejects.toThrow('HTTP 500');
  });
});
