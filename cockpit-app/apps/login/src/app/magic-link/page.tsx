import { useEffect, useState } from 'react';
import { Button } from '@cockpit-app/shared-react-ui';
import { environments, resolveRedirectTarget } from '@cockpit-app/shared-utils';
import {
  magicLinkFailure,
  previewMagicLink,
  redeemMagicLink,
} from '@cockpit-app/common-shared-data-access';
import { LoginShell } from '../../components/LoginShell';

const FAILURE_MESSAGES = {
  link_expired: 'This link has expired.',
  link_used: 'This link was already used.',
  link_cancelled: 'This link was replaced by a newer one, or cancelled.',
  link_invalid: 'This link is not valid.',
  code_wrong: 'This link is not valid.',
  unknown: "Couldn't check this link. Please try again.",
} as const;

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; emailHint: string }
  | { kind: 'failed'; message: string };

/** Where the emailed link lands: shows who it signs in and waits for a click, so only a click uses it up. */
export default function MagicLinkPage() {
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    previewMagicLink(token)
      .then((emailHint) => setStatus({ kind: 'ready', emailHint }))
      .catch((e) =>
        setStatus({
          kind: 'failed',
          message: FAILURE_MESSAGES[magicLinkFailure(e)],
        }),
      );
  }, [token]);

  const signIn = async () => {
    setSigningIn(true);
    try {
      const { redirect_uri } = await redeemMagicLink(token);
      window.location.replace(
        resolveRedirectTarget(redirect_uri, environments),
      );
    } catch (e) {
      setStatus({
        kind: 'failed',
        message: FAILURE_MESSAGES[magicLinkFailure(e)],
      });
    }
  };

  return (
    <LoginShell>
      {status.kind === 'loading' && (
        <p className="mt-4 text-sm">Checking your link...</p>
      )}
      {status.kind === 'ready' && (
        <>
          <p className="mt-4 text-center text-xl font-medium">
            Sign in as {status.emailHint} on this device
          </p>
          <Button className="mt-8 w-full" disabled={signingIn} onClick={signIn}>
            {signingIn ? 'Signing in...' : 'Sign in'}
          </Button>
        </>
      )}
      {status.kind === 'failed' && (
        <>
          <p className="mt-4 text-center text-xl font-medium">
            {status.message}
          </p>
          <Button
            className="mt-8 w-full"
            onClick={() => window.location.replace('/')}
          >
            Send me a new link
          </Button>
        </>
      )}
    </LoginShell>
  );
}
