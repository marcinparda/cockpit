import { useEffect, useRef } from 'react';
import {
  useSettings,
  useUpdateSettings,
} from '@cockpit-app/habits-data-access';
import { deviceTimeZone, todayIn } from './today';

/**
 * Today (`YYYY-MM-DD`) in the saved Settings timezone, the same day the API uses.
 * `undefined` while Settings load. If Settings fail to load, the device's timezone is used.
 * When Settings hold no timezone, the device's is saved once; a saved one is never overwritten.
 */
export function useToday(): string | undefined {
  const { data: settings, isLoading } = useSettings();
  const { mutate: updateSettings } = useUpdateSettings();
  const requested = useRef(false);

  const needsTimezone = !!settings && !settings.timezone;
  useEffect(() => {
    if (!needsTimezone || requested.current) return;
    requested.current = true;
    updateSettings({ timezone: deviceTimeZone() });
  }, [needsTimezone, updateSettings]);

  if (isLoading) return undefined;
  return todayIn(settings?.timezone);
}
