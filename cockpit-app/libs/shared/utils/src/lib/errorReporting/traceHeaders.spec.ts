// @vitest-environment jsdom
// Its own file: the SDK's tracing keeps state for the page, so each file starts from a fresh one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Transport } from '@grafana/faro-web-sdk';
import { setErrorSink } from './sink';
import { startErrorReporting } from './startErrorReporting';

vi.mock('../environments/environments', () => ({
  environments: { mode: 'production', faroUrl: '', apiUrl: '' },
}));

const silentTransport = {
  name: 'silent',
  version: '1',
  send: () => undefined,
  getIgnoreUrls: () => [],
  isBatched: () => false,
} as unknown as Transport;

describe('trace headers', () => {
  afterEach(() => {
    setErrorSink(null);
    vi.unstubAllGlobals();
  });

  it('sends trace headers to the Cockpit API only', async () => {
    const calls: Array<{ url: string; headers: Headers }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({
          url: String(input),
          headers: new Headers(init?.headers),
        });
        return new Response('{}');
      }),
    );
    await startErrorReporting('login', {
      collectorUrl: 'https://faro.parda.me/collect',
      apiUrl: 'https://api.parda.me',
      version: 'abc1234',
      transports: [silentTransport],
    });

    // eslint-disable-next-line @nx/workspace-no-raw-fetch -- the test watches what the SDK adds to a plain fetch.

    await fetch('https://api.parda.me/api/v1/habits');
    // eslint-disable-next-line @nx/workspace-no-raw-fetch -- the test watches what the SDK adds to a plain fetch.
    await fetch('https://example.com/data');
    // eslint-disable-next-line @nx/workspace-no-raw-fetch -- the test watches what the SDK adds to a plain fetch.
    await fetch('https://api.parda.me.evil.example/api');

    const byUrl = (url: string) => calls.find((c) => c.url === url);
    expect(
      byUrl('https://api.parda.me/api/v1/habits')?.headers.get('traceparent'),
    ).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/);
    expect(byUrl('https://example.com/data')?.headers.has('traceparent')).toBe(
      false,
    );
    expect(
      byUrl('https://api.parda.me.evil.example/api')?.headers.has(
        'traceparent',
      ),
    ).toBe(false);
  });
});
