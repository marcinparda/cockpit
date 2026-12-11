import { useState } from 'react';
import { Button, Input, Label } from '@cockpit-app/shared-react-ui';
import { resolveRedirectTarget } from '@cockpit-app/shared-utils';
import { environments } from '@cockpit-app/shared-utils';
import {
  magicLinkFailure,
  redeemMagicLinkCode,
} from '@cockpit-app/common-shared-data-access';

interface CheckYourEmailProps {
  message: string;
  requestId: string;
  onResend: () => void;
  resending: boolean;
  resendError: string | null;
  onBack: () => void;
}

const FAILURE_MESSAGES = {
  code_wrong: 'That code is wrong. Check the email and try again.',
  link_cancelled:
    'Too many wrong codes, or a newer link replaced this one. Request a new link.',
  link_expired: 'This code expired. Request a new link.',
  link_used: 'This code was already used. Request a new link.',
  link_invalid: 'This code is not valid. Request a new link.',
  unknown: "Couldn't check the code. Please try again.",
} as const;

/** The "Check your email" state: the 6-digit code field, resend, and the way back to the password form. */
export function CheckYourEmail({
  message,
  requestId,
  onResend,
  resending,
  resendError,
  onBack,
}: CheckYourEmailProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submitCode = async (formData: FormData) => {
    setPending(true);
    setError(null);
    try {
      const { redirect_uri } = await redeemMagicLinkCode(
        requestId,
        String(formData.get('code') ?? '').trim(),
      );
      window.location.replace(
        resolveRedirectTarget(redirect_uri, environments),
      );
    } catch (e) {
      setError(FAILURE_MESSAGES[magicLinkFailure(e)]);
      setPending(false);
    }
  };

  return (
    <>
      <p className="mt-4 text-xl font-medium">Check your email</p>
      <p className="text-muted-foreground mt-2 text-center text-sm">
        {message}. Open the link on this device, or type the 6-digit code here.
      </p>

      <form className="mt-8 w-full space-y-4" action={submitCode}>
        <div className="flex w-full flex-col gap-2">
          <Label htmlFor="code">6-digit code</Label>
          <Input
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            placeholder="123456"
            required
            disabled={pending}
            autoComplete="one-time-code"
          />
        </div>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Checking...' : 'Sign in with code'}
        </Button>
        {(error ?? resendError) && (
          <div role="alert" className="text-center text-sm text-red-500">
            {error ?? resendError}
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={pending || resending}
          onClick={onResend}
        >
          {resending ? 'Sending...' : 'Resend the link'}
        </Button>
        <Button
          type="button"
          variant="link"
          className="w-full"
          onClick={onBack}
        >
          Back to password
        </Button>
      </form>
    </>
  );
}
