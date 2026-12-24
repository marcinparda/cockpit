import {
  getCurrentUser,
  login,
  getMagicLinkAvailability,
  previewMagicLink,
  redeemMagicLink,
  redeemMagicLinkCode,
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
const MAGIC_LINK_FAILURES = [
  'link_expired',
  'link_used',
  'link_cancelled',
  'link_invalid',
  'code_wrong',
] as const;

type MagicLinkFailure = (typeof MAGIC_LINK_FAILURES)[number] | 'unknown';

function magicLinkFailure(error: unknown): MagicLinkFailure {
  const message = error instanceof Error ? error.message : '';
  return MAGIC_LINK_FAILURES.find((f) => message.includes(f)) ?? 'unknown';
}

export {
  getMagicLinkAvailability,
  previewMagicLink,
  redeemMagicLink,
  redeemMagicLinkCode,
  requestMagicLink,
  magicLinkFailure,
  getCurrentUser,
  login,
  isLoggedIn,
  logoutAndRedirect,
};
