import {
  getCurrentUser,
  changePassword,
  login,
  logout,
  getMagicLinkAvailability,
  previewMagicLink,
  redeemMagicLink,
  redeemMagicLinkCode,
  refreshAccessToken,
  requestMagicLink,
} from './api';
import { logoutAndRedirect } from './redirect';

/**
 * Checks if the user is currently logged in (via API call).
 */
async function isLoggedIn(withRedirect = true): Promise<boolean> {
  try {
    const user = await getCurrentUser(withRedirect);
    if (!user) return false;
    return true;
  } catch {
    return false;
  }
}

/** Why a magic link or code can't be used: the API's `detail` on a 410 or 400. */
type MagicLinkFailure =
  | 'link_expired'
  | 'link_used'
  | 'link_cancelled'
  | 'link_invalid'
  | 'code_wrong'
  | 'unknown';

const MAGIC_LINK_FAILURES: MagicLinkFailure[] = [
  'link_expired',
  'link_used',
  'link_cancelled',
  'link_invalid',
  'code_wrong',
];

function magicLinkFailure(error: unknown): MagicLinkFailure {
  const message = error instanceof Error ? error.message : '';
  return MAGIC_LINK_FAILURES.find((f) => message.includes(f)) ?? 'unknown';
}

export type { MagicLinkFailure };

export {
  getMagicLinkAvailability,
  previewMagicLink,
  redeemMagicLink,
  redeemMagicLinkCode,
  requestMagicLink,
  magicLinkFailure,
  getCurrentUser,
  changePassword,
  login,
  logout,
  refreshAccessToken,
  isLoggedIn,
  logoutAndRedirect,
};
