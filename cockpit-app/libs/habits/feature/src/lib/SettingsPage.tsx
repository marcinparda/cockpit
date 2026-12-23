import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Snowflake } from 'lucide-react';
import {
  fetchVapidPublicKey,
  useFreezes,
  useSettings,
  useUpdateSettings,
} from '@cockpit-app/habits-data-access';
import {
  PageHeader,
  SectionHeading,
  Switch,
  ClockTimePicker,
} from '@cockpit-app/habits-ui';
import { Button } from '@cockpit-app/shared-react-ui';
import { freezeCounts } from './freezes';
import { useToday } from './useToday';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function SettingsPage() {
  const { data: settings, isLoading } = useSettings();
  const {
    mutate: updateSettings,
    isPending,
    isError: saveFailed,
  } = useUpdateSettings();
  const { data: freezes = [] } = useFreezes();
  const today = useToday();
  const freezeTotals = today ? freezeCounts(freezes, today) : null;
  const [pushError, setPushError] = useState<string | null>(null);
  const [isSubscribing, setIsSubscribing] = useState(false);

  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const reminderTime = (settings?.reminder_time ?? '').slice(0, 5);

  function handleReminderChange(value: string) {
    // Default the timezone to the browser's the first time a reminder is set.
    updateSettings({
      reminder_time: value,
      ...(settings?.timezone ? {} : { timezone: browserTimezone }),
    });
  }

  async function handlePushToggle() {
    const currentlyEnabled = settings?.notifications_enabled ?? false;

    if (currentlyEnabled) {
      updateSettings({ notifications_enabled: false, push_subscription: null });
      return;
    }

    setPushError(null);
    setIsSubscribing(true);

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushError(
          'Push notification permission was denied. Please enable it in your browser settings.',
        );
        setIsSubscribing(false);
        return;
      }

      const vapidPublicKey = await fetchVapidPublicKey();
      const serviceWorkerRegistration = await navigator.serviceWorker.ready;
      const subscription =
        await serviceWorkerRegistration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });

      const subscriptionJson = subscription.toJSON();
      updateSettings({
        notifications_enabled: true,
        push_subscription: subscriptionJson as Record<string, unknown>,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to enable push notifications';
      setPushError(message);
    } finally {
      setIsSubscribing(false);
    }
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <PageHeader title="Settings" />
        <p className="text-muted-foreground mt-4">Loading...</p>
      </div>
    );
  }

  const notificationsEnabled = settings?.notifications_enabled ?? false;

  return (
    <div className="container mx-auto flex flex-col gap-6 px-4 py-6">
      <PageHeader title="Settings" />

      <section aria-labelledby="notifications-heading">
        <SectionHeading id="notifications-heading" className="mb-4">
          Notifications
        </SectionHeading>
        <div className="flex items-center justify-between rounded-lg border p-4">
          <div>
            <p className="font-medium">Push Notifications</p>
            <p className="text-muted-foreground text-sm">
              Receive reminders to log your habits
            </p>
          </div>
          <Switch
            data-testid="push-toggle"
            aria-label="Push Notifications"
            checked={notificationsEnabled}
            disabled={isPending || isSubscribing}
            onCheckedChange={() => void handlePushToggle()}
          />
        </div>

        {pushError && (
          <p role="alert" className="text-destructive mt-2 text-sm">
            {pushError}
          </p>
        )}
      </section>

      <section aria-labelledby="freezes-heading">
        <SectionHeading id="freezes-heading" className="mb-4">
          Streaks
        </SectionHeading>
        <Link
          to="/settings/freezes"
          className="hover:bg-muted/50 flex items-center justify-between rounded-lg border p-4"
        >
          <span className="flex items-center gap-3">
            <Snowflake className="text-sky-600" size={20} aria-hidden="true" />
            <span>
              <span className="block font-medium">Streak freezes</span>
              <span className="text-muted-foreground block text-sm">
                {freezeTotals
                  ? `${freezeTotals.active} active · ${freezeTotals.upcoming} upcoming`
                  : 'Manage freezes'}
              </span>
            </span>
          </span>
          <ChevronRight
            className="text-muted-foreground"
            size={18}
            aria-hidden="true"
          />
        </Link>
      </section>

      <section aria-labelledby="reminder-heading">
        <SectionHeading id="reminder-heading" className="mb-4">
          Daily reminder
        </SectionHeading>
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p className="text-muted-foreground text-sm">
            One reminder a day, sent only if some habits are still not logged.
          </p>
          <div className="flex items-center gap-3">
            <ClockTimePicker
              data-testid="reminder-time"
              value={reminderTime || null}
              disabled={isPending}
              onChange={handleReminderChange}
            />
            {reminderTime && (
              <Button
                data-testid="reminder-clear"
                type="button"
                variant="link"
                size="sm"
                disabled={isPending}
                onClick={() => updateSettings({ reminder_time: null })}
                className="text-muted-foreground underline"
              >
                Clear
              </Button>
            )}
          </div>
          {saveFailed && (
            <p role="alert" className="text-destructive text-sm">
              Couldn&apos;t save your settings. Please try again.
            </p>
          )}
          <p className="text-muted-foreground text-sm">
            Timezone:{' '}
            <span className="text-foreground font-medium">
              {settings?.timezone ?? browserTimezone}
            </span>
          </p>
        </div>
      </section>
    </div>
  );
}
