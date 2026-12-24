/** `YYYY-MM-DD` of `now` as seen in the IANA `timeZone`. Throws RangeError for an unknown zone. */
export function dateKeyInTimeZone(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Today in the saved timezone; an unknown or missing zone falls back to the device's. */
export function todayIn(
  timeZone: string | null | undefined,
  now: Date = new Date(),
): string {
  if (timeZone) {
    try {
      return dateKeyInTimeZone(now, timeZone);
    } catch {
      // unknown zone: use the device's
    }
  }
  return dateKeyInTimeZone(now, deviceTimeZone());
}
