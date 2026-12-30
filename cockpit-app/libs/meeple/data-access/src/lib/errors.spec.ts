import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './errors';

describe('apiErrorMessage', () => {
  it('returns the detail of the API', () => {
    const error = new Error(
      'HTTP 415: Unsupported Media Type - {"detail":"Only audio files are accepted"}',
    );

    expect(apiErrorMessage(error)).toBe('Only audio files are accepted');
  });

  it('returns the message when the body is not JSON', () => {
    expect(apiErrorMessage(new Error('HTTP 500: Boom - oops'))).toBe(
      'HTTP 500: Boom - oops',
    );
    expect(apiErrorMessage('plain')).toBe('plain');
  });
});
