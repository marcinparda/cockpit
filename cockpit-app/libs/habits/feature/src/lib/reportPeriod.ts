import { parseDateKey, toDateKey } from '@cockpit-app/habits-ui';

export interface ReportPeriod {
  from: string;
  to: string;
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateKey(key: string | null): key is string {
  return !!key && DATE_KEY.test(key) && toDateKey(parseDateKey(key)) === key;
}

/**
 * The Report period of the URL's `from` and `to`. Missing or invalid params, a `to` after today or
 * a `from` after `to` fall back to the 1st of the current month through today.
 */
export function parseReportPeriod(
  params: URLSearchParams,
  today: string,
): ReportPeriod {
  const from = params.get('from');
  const to = params.get('to');
  if (isValidDateKey(from) && isValidDateKey(to) && from <= to && to <= today) {
    return { from, to };
  }
  return { from: `${today.slice(0, 8)}01`, to: today };
}
