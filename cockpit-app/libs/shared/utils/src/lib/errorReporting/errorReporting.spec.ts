// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transport, TransportItem } from '@grafana/faro-web-sdk';
import { logger } from '../logger';
import { reactErrorHandlers } from './reactErrorHandlers';
import { setErrorSink } from './sink';
import { startErrorReporting } from './startErrorReporting';

const mockMode = { value: 'production' };

vi.mock('../environments/environments', () => ({
  environments: {
    get mode() {
      return mockMode.value;
    },
    faroUrl: '',
    apiUrl: 'https://api.parda.me',
  },
}));

function fakeTransport() {
  const sent: TransportItem[] = [];
  const transport = {
    name: 'fake',
    version: '1',
    send: (items: TransportItem | TransportItem[]) => {
      sent.push(...[items].flat());
    },
    getIgnoreUrls: () => [],
    isBatched: () => false,
  } as unknown as Transport;
  return { transport, sent };
}

const config = {
  collectorUrl: 'https://faro.parda.me/collect',
  apiUrl: 'https://api.parda.me',
  version: 'abc1234',
};

async function started(transport: Transport) {
  await startErrorReporting('login', { ...config, transports: [transport] });
}

function exceptionValues(sent: TransportItem[]): string[] {
  return sent
    .filter((item) => item.type === 'exception')
    .map((item) => (item.payload as { value: string }).value);
}

describe('error reporting', () => {
  beforeEach(() => {
    mockMode.value = 'production';
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.history.replaceState({}, '', '/habits/42?day=2026-01-01');
  });

  afterEach(() => {
    setErrorSink(null);
    vi.restoreAllMocks();
  });

  it('reports an unhandled error with the App, version and route', async () => {
    const { transport, sent } = fakeTransport();
    await started(transport);

    // The browser would log it as uncaught; the test only needs the SDK to see it.
    window.addEventListener('error', (event) => event.preventDefault(), {
      once: true,
    });
    window.dispatchEvent(
      new ErrorEvent('error', {
        error: new Error('render exploded'),
        message: 'render exploded',
      }),
    );

    const item = sent.find((i) => i.type === 'exception');
    expect(item).toBeDefined();
    expect((item?.payload as { value: string }).value).toBe('render exploded');
    expect(item?.meta.app).toMatchObject({ name: 'login', version: 'abc1234' });
    expect(item?.meta.view?.name).toBe('/habits/:id');
  });

  it('reports an unhandled promise rejection', async () => {
    const { transport, sent } = fakeTransport();
    await started(transport);

    const event = new Event('unhandledrejection');
    Object.assign(event, { reason: new Error('request rejected') });
    window.dispatchEvent(event);

    expect(exceptionValues(sent)).toContain('request rejected');
  });

  it('reports an error passed to the logger in production, not debug', async () => {
    const { transport, sent } = fakeTransport();
    await started(transport);

    logger.debug('only for developers');
    logger.error('saving the habit failed', new Error('HTTP 500'));
    logger.error('no error object here');

    expect(exceptionValues(sent)).toEqual(['HTTP 500', 'no error object here']);
    expect(JSON.stringify(sent)).not.toContain('only for developers');
  });

  it('reports React render errors, caught or not', async () => {
    const { transport, sent } = fakeTransport();
    await started(transport);

    reactErrorHandlers.onCaughtError(new Error('boundary caught'), {
      componentStack: '\n at Page',
    });
    reactErrorHandlers.onUncaughtError(new Error('nobody caught'), {});

    expect(exceptionValues(sent)).toEqual(['boundary caught', 'nobody caught']);
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it('removes query values, tokens and email addresses before sending', async () => {
    const { transport, sent } = fakeTransport();
    await started(transport);

    logger.error(
      'failed',
      new Error(
        'GET https://api.parda.me/notes?q=my-private-note failed for jan@example.com with Bearer abc123token',
      ),
    );

    const body = JSON.stringify(sent);
    expect(body).not.toContain('my-private-note');
    expect(body).not.toContain('jan@example.com');
    expect(body).not.toContain('abc123token');
    expect(body).not.toContain('day=2026-01-01');
  });

  it('does nothing and breaks nothing with no collector configured', async () => {
    await expect(
      startErrorReporting('login', { ...config, collectorUrl: '' }),
    ).resolves.toBeUndefined();

    expect(() => logger.error('nobody listens')).not.toThrow();
  });

  it('breaks nothing when the SDK cannot start', async () => {
    const { transport } = fakeTransport();
    await expect(
      startErrorReporting('login', {
        ...config,
        apiUrl: 'not a url',
        transports: [transport],
      }),
    ).resolves.toBeUndefined();

    expect(() => logger.error('still fine')).not.toThrow();
  });

  it('does not report from development', async () => {
    mockMode.value = 'development';
    const { transport, sent } = fakeTransport();
    await started(transport);

    logger.error('local problem', new Error('local'));

    expect(exceptionValues(sent)).toEqual([]);
  });
});
