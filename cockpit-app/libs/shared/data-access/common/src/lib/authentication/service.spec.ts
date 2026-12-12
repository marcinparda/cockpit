import { vi, describe, it, expect } from 'vitest';

vi.mock('./api', () => ({
  getCurrentUser: vi.fn(),
  changePassword: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  refreshAccessToken: vi.fn(),
  getMagicLinkAvailability: vi.fn(),
  previewMagicLink: vi.fn(),
  redeemMagicLink: vi.fn(),
  redeemMagicLinkCode: vi.fn(),
  requestMagicLink: vi.fn(),
}));

import { isLoggedIn, magicLinkFailure } from './service';
import { getCurrentUser } from './api';

describe('isLoggedIn', () => {
  it('returns true when getCurrentUser resolves with a user', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      user_id: '1',
      email: 'a@b.com',
      is_active: true,
      password_changed: false,
      created_at: '2024-01-01',
    });
    expect(await isLoggedIn()).toBe(true);
  });

  it('returns false when getCurrentUser resolves with null', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null as never);
    expect(await isLoggedIn()).toBe(false);
  });

  it('returns false when getCurrentUser throws', async () => {
    vi.mocked(getCurrentUser).mockRejectedValue(new Error('unauthorized'));
    expect(await isLoggedIn()).toBe(false);
  });

  it('passes withRedirect argument to getCurrentUser', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      user_id: '1',
      email: 'a@b.com',
      is_active: true,
      password_changed: false,
      created_at: '2024-01-01',
    });
    await isLoggedIn(false);
    expect(getCurrentUser).toHaveBeenCalledWith(false);
  });
});

describe('magicLinkFailure', () => {
  it.each([
    'link_expired',
    'link_used',
    'link_cancelled',
    'link_invalid',
    'code_wrong',
  ])('reads %s from the API error', (reason) => {
    const error = new Error(`HTTP 410: Gone - {"detail":"${reason}"}`);
    expect(magicLinkFailure(error)).toBe(reason);
  });

  it('is unknown for any other error', () => {
    expect(magicLinkFailure(new Error('HTTP 500: Server Error'))).toBe(
      'unknown',
    );
    expect(magicLinkFailure('boom')).toBe('unknown');
  });
});
