import { describe, expect, it } from 'vitest';
import { routeOf, scrubDeep, scrubText } from './scrub';

describe('scrubText', () => {
  it('removes query values and keeps the keys', () => {
    expect(
      scrubText('GET https://api.parda.me/notes?q=my%20secret&page=2 failed'),
    ).not.toContain('secret');
    expect(scrubText('https://api.parda.me/search?query=salary&limit=5')).toBe(
      'https://api.parda.me/search?query=[redacted]&limit=[redacted]',
    );
  });

  it('removes tokens', () => {
    // Built from parts: a literal token-shaped string trips secret scanners.
    const jwt = [
      'eyJhbGciOiJIUzI1NiJ9',
      'eyJzdWIiOiIxIn0',
      'c2lnbmF0dXJl',
    ].join('.');
    expect(scrubText(`Authorization: Bearer abc.def-123`)).not.toContain(
      'abc.def',
    );
    expect(scrubText(`got ${jwt} back`)).not.toContain(jwt);
    expect(scrubText('{"access_token":"s3cr3t-value"}')).not.toContain(
      's3cr3t',
    );
    expect(scrubText('password=hunter2')).not.toContain('hunter2');
  });

  it('removes email addresses', () => {
    expect(scrubText('user jan.kowalski+test@example.com not found')).toBe(
      'user [redacted] not found',
    );
  });

  it('keeps text that holds none of it', () => {
    expect(scrubText('Cannot read properties of undefined')).toBe(
      'Cannot read properties of undefined',
    );
  });
});

describe('scrubDeep', () => {
  it('scrubs every string in nested values and leaves the rest', () => {
    expect(
      scrubDeep({
        value: 'mail a@b.co',
        frames: [{ filename: 'https://x.y/a.js?v=1', lineno: 3 }],
        flag: true,
        none: null,
      }),
    ).toEqual({
      value: 'mail [redacted]',
      frames: [{ filename: 'https://x.y/a.js?v=[redacted]', lineno: 3 }],
      flag: true,
      none: null,
    });
  });
});

describe('routeOf', () => {
  it('drops query and fragment and replaces identifiers', () => {
    expect(routeOf('/habits/42/entries?day=2026-01-01#top')).toBe(
      '/habits/:id/entries',
    );
    expect(routeOf('/notes/0b8f5c1e-5d0a-4a37-9d0e-6b1c2f3a4d5e')).toBe(
      '/notes/:id',
    );
    expect(routeOf('/')).toBe('/');
    expect(routeOf('')).toBe('/');
  });
});
