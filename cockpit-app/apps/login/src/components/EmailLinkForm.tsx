import { Button, Input, Label } from '@cockpit-app/shared-react-ui';

interface EmailLinkFormProps {
  defaultEmail: string;
  onSend: (email: string) => void;
  sending: boolean;
  error: string | null;
  onBack: () => void;
}

/** The "Login with email" state: only the email field, to request a magic link. */
export function EmailLinkForm({
  defaultEmail,
  onSend,
  sending,
  error,
  onBack,
}: EmailLinkFormProps) {
  const submit = (formData: FormData) => {
    onSend(String(formData.get('email') ?? '').trim());
  };

  return (
    <>
      <p className="mt-4 text-xl font-medium">Login with email</p>
      <p className="text-muted-foreground mt-2 text-center text-sm">
        We'll email you a sign-in link and a 6-digit code.
      </p>

      <form className="mt-8 flex w-full flex-col gap-4" action={submit}>
        <div className="flex w-full flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="Email"
            required
            disabled={sending}
            autoComplete="username"
            defaultValue={defaultEmail}
          />
        </div>
        <Button type="submit" className="w-full" disabled={sending}>
          {sending ? 'Sending...' : 'Email me a sign-in link'}
        </Button>
        {error && (
          <div role="alert" className="text-center text-sm text-red-500">
            {error}
          </div>
        )}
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
