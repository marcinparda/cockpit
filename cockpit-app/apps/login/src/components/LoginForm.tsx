import { Label, Input, Button } from '@cockpit-app/shared-react-ui';
import { resolveRedirectTarget } from '@cockpit-app/shared-utils';
import { useActionState, useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';
import {
  getMagicLinkAvailability,
  login,
  requestMagicLink,
} from '@cockpit-app/common-shared-data-access';
import { environments } from '@cockpit-app/shared-utils';
import { CheckYourEmail } from './CheckYourEmail';
import { redirectAfterLogin } from './redirectAfterLogin';
import { LoginShell } from './LoginShell';

const REQUESTED = 'If that email has an account, a link is on its way';

function redirectUriParam(): string | null {
  return new URLSearchParams(window.location.search).get('redirect_uri');
}

export function LoginForm(props: React.ComponentProps<'div'>) {
  const [state, formAction] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      const email = formData.get('email') as string;
      const password = formData.get('password') as string;
      const loggedIn = await login(email, password);
      if (loggedIn) {
        redirectAfterLogin(redirectUriParam());
        return { error: null, success: true };
      }
      return { error: 'Invalid email or password', success: false };
    },
    { error: null, success: false },
  );

  const { pending } = useFormStatus();
  const [magicLinkAvailable, setMagicLinkAvailable] = useState(false);
  const [requested, setRequested] = useState<{
    email: string;
    requestId: string;
  } | null>(null);
  const [magicLinkError, setMagicLinkError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getMagicLinkAvailability()
      .then(setMagicLinkAvailable)
      .catch(() => setMagicLinkAvailable(false));
  }, []);

  const sendLink = async (email: string) => {
    setSending(true);
    setMagicLinkError(null);
    try {
      const { request_id } = await requestMagicLink(
        email,
        resolveRedirectTarget(redirectUriParam(), environments),
      );
      setRequested({ email, requestId: request_id });
    } catch {
      setMagicLinkError("Couldn't send the link. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const onEmailMeALink = (event: React.MouseEvent<HTMLButtonElement>) => {
    const emailInput = event.currentTarget.form?.elements.namedItem('email') as
      | HTMLInputElement
      | null
      | undefined;
    const email = emailInput?.value.trim() ?? '';
    if (!email || !emailInput?.checkValidity()) {
      setMagicLinkError('Enter your email to get a sign-in link');
      return;
    }
    void sendLink(email);
  };

  if (requested) {
    return (
      <LoginShell {...props}>
        <CheckYourEmail
          message={REQUESTED}
          requestId={requested.requestId}
          onResend={() => sendLink(requested.email)}
          resending={sending}
          resendError={magicLinkError}
          onBack={() => setRequested(null)}
        />
      </LoginShell>
    );
  }

  return (
    <LoginShell {...props}>
      <p className="mt-4 text-xl font-medium">Login to Cockpit</p>

      <form className="mt-8 flex w-full flex-col gap-4" action={formAction}>
        <div className="flex w-full flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="Email"
            required
            disabled={pending}
            autoComplete="username"
          />
        </div>
        <div className="flex w-full flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            placeholder="Password"
            required
            disabled={pending}
            autoComplete="current-password"
          />
        </div>
        <Button type="submit" className="mt-4 w-full" disabled={pending}>
          {pending ? 'Logging in...' : 'Login'}
        </Button>
        {magicLinkAvailable && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={pending || sending}
            onClick={onEmailMeALink}
          >
            {sending ? 'Sending...' : 'Email me a sign-in link'}
          </Button>
        )}
        {magicLinkError && (
          <div role="alert" className="text-center text-sm text-red-500">
            {magicLinkError}
          </div>
        )}
        {state.error && (
          <div className="text-center text-sm text-red-500">{state.error}</div>
        )}
        {state.success && (
          <div className="text-center text-sm text-green-500">
            Login successful!
          </div>
        )}
      </form>
    </LoginShell>
  );
}
