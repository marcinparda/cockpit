import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import { fetcher, HttpError } from './fetcher';

const { mockRefreshAccessToken, mockLogout } = vi.hoisted(() => ({
  mockRefreshAccessToken: vi.fn(),
  mockLogout: vi.fn(),
}));

vi.mock('../authentication/api', () => ({
  refreshAccessToken: mockRefreshAccessToken,
  logout: mockLogout,
}));

vi.mock('@cockpit-app/shared-utils', () => ({
  environments: {
    loginUrl: 'http://localhost/login',
    apiUrl: 'http://localhost',
  },
}));

function makeResponse(status: number, body?: unknown, ok?: boolean) {
  return {
    status,
    ok: ok ?? (status >= 200 && status < 300),
    statusText: 'Status',
    json: vi.fn().mockResolvedValue(body),
    text: vi.fn().mockResolvedValue(''),
  };
}

describe('fetcher', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('window', { location: { href: 'http://localhost/app' } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should return Zod-parsed data on 200 response', async () => {
    const schema = z.object({ name: z.string() });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(200, { name: 'test' })),
    );

    const result = await fetcher({
      url: '/api/test',
      responseDataSchema: schema,
    });
    expect(result).toEqual({ name: 'test' });
  });

  it('should return undefined on 204 response when schema allows undefined', async () => {
    const schema = z.undefined();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse(204)));

    const result = await fetcher({
      url: '/api/test',
      responseDataSchema: schema,
    });
    expect(result).toBeUndefined();
  });

  it('should retry and return data when 401 followed by successful refreshAccessToken', async () => {
    const schema = z.object({ id: z.number() });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(401, undefined, false))
      .mockResolvedValueOnce(makeResponse(200, { id: 1 }));
    vi.stubGlobal('fetch', fetchMock);
    mockRefreshAccessToken.mockResolvedValue(undefined);

    const result = await fetcher({
      url: '/api/test',
      responseDataSchema: schema,
    });
    expect(result).toEqual({ id: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('should call logout and redirect when 401 + refreshAccessToken throws + withRedirect=true', async () => {
    const schema = z.object({ id: z.number() });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(401, undefined, false)),
    );
    mockRefreshAccessToken.mockRejectedValue(new Error('refresh failed'));
    mockLogout.mockResolvedValue(undefined);

    await expect(
      fetcher({
        url: '/api/test',
        responseDataSchema: schema,
        withRedirect: true,
      }),
    ).rejects.toThrow('HTTP 401');
    expect(mockLogout).toHaveBeenCalled();
    expect(globalThis.window.location.href).toContain('localhost/login');
  });

  it('should call logout but NOT redirect when 401 + refreshAccessToken throws + withRedirect=false', async () => {
    const schema = z.object({ id: z.number() });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(401, undefined, false)),
    );
    mockRefreshAccessToken.mockRejectedValue(new Error('refresh failed'));

    const originalHref = globalThis.window.location.href;
    await expect(
      fetcher({
        url: '/api/test',
        responseDataSchema: schema,
        withRedirect: false,
      }),
    ).rejects.toThrow('HTTP 401');
    // logout should NOT be called since withRedirect=false skips the logout+redirect block
    expect(mockLogout).not.toHaveBeenCalled();
    expect(globalThis.window.location.href).toBe(originalHref);
  });

  it('should throw with status message on 500 response', async () => {
    const schema = z.object({ id: z.number() });
    const resp = {
      status: 500,
      ok: false,
      statusText: 'Internal Server Error',
      text: vi.fn().mockResolvedValue('server error'),
      json: vi.fn(),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp));

    await expect(
      fetcher({ url: '/api/test', responseDataSchema: schema }),
    ).rejects.toThrow('HTTP 500');
  });

  it('should throw an HttpError with the status and the body', async () => {
    const schema = z.object({ id: z.number() });
    const resp = {
      status: 500,
      ok: false,
      statusText: 'Internal Server Error',
      text: vi.fn().mockResolvedValue('server error'),
      json: vi.fn(),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp));

    const error = await fetcher({
      url: '/api/test',
      responseDataSchema: schema,
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ status: 500, body: 'server error' });
    expect((error as Error).message).toBe(
      'HTTP 500: Internal Server Error - server error',
    );
  });

  it('should throw ZOD ERROR on Zod parse error', async () => {
    const schema = z.object({ required: z.string() });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(200, { wrong: 'field' })),
    );

    await expect(
      fetcher({ url: '/api/test', responseDataSchema: schema }),
    ).rejects.toThrow('[ZOD ERROR]');
  });

  it('should not set credentials when withCredentials=false', async () => {
    const schema = z.object({ ok: z.boolean() });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(makeResponse(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await fetcher({
      url: '/api/test',
      responseDataSchema: schema,
      withCredentials: false,
    });

    const calledOptions = fetchMock.mock.calls[0][1];
    expect(calledOptions.credentials).toBeUndefined();
  });

  it('should call refreshAccessToken once when parallel requests all get 401', async () => {
    const schema = z.object({ id: z.number() });
    const calls = new Map<string, number>();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        const n = (calls.get(url) ?? 0) + 1;
        calls.set(url, n);
        return n === 1
          ? makeResponse(401, undefined, false)
          : makeResponse(200, { id: 1 });
      }),
    );
    mockRefreshAccessToken.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 10)),
    );

    const results = await Promise.all(
      ['/a', '/b', '/c'].map((url) =>
        fetcher({ url, responseDataSchema: schema }),
      ),
    );

    expect(results).toEqual([{ id: 1 }, { id: 1 }, { id: 1 }]);
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1);
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('should reject on 401 without refreshing when withRefresh is false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(401, undefined, false)),
    );

    await expect(
      fetcher({
        url: '/api/test',
        responseDataSchema: z.object({}),
        withRefresh: false,
      }),
    ).rejects.toThrow('HTTP 401');
    expect(mockRefreshAccessToken).not.toHaveBeenCalled();
  });

  it('should settle when the refresh call itself gets a 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(401, undefined, false)),
    );
    mockRefreshAccessToken.mockImplementation(() =>
      fetcher({
        url: '/refresh',
        responseDataSchema: z.object({}),
        withRefresh: false,
      }),
    );

    await expect(
      fetcher({
        url: '/api/test',
        responseDataSchema: z.object({}),
        withRedirect: false,
      }),
    ).rejects.toThrow('HTTP 401');
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it('should log out and redirect when the refresh call itself gets a 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(401, undefined, false)),
    );
    mockRefreshAccessToken.mockImplementation(() =>
      fetcher({
        url: '/refresh',
        responseDataSchema: z.object({}),
        withRefresh: false,
      }),
    );
    mockLogout.mockResolvedValue(undefined);

    await expect(
      fetcher({ url: '/api/test', responseDataSchema: z.object({}) }),
    ).rejects.toThrow('HTTP 401');
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(globalThis.window.location.href).toContain('localhost/login');
  });

  it('should start a new refresh after the previous one settled', async () => {
    const schema = z.object({ id: z.number() });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(401, undefined, false))
      .mockResolvedValueOnce(makeResponse(200, { id: 1 }))
      .mockResolvedValueOnce(makeResponse(401, undefined, false))
      .mockResolvedValueOnce(makeResponse(200, { id: 2 }));
    vi.stubGlobal('fetch', fetchMock);
    mockRefreshAccessToken.mockResolvedValue(undefined);

    await fetcher({ url: '/a', responseDataSchema: schema });
    await fetcher({ url: '/b', responseDataSchema: schema });

    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(2);
  });
});
