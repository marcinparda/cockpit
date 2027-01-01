import { HttpError } from '@cockpit-app/common-shared-data-access';

/**
 * The API's `detail` out of the `HttpError` `fetcher` throws (body `{"detail":"..."}`),
 * or the error's own message when there is none.
 */
export function apiErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (!(error instanceof HttpError)) return message;
  try {
    const detail: unknown = JSON.parse(error.body).detail;
    if (typeof detail === 'string') return detail;
  } catch {
    // Not a JSON body: show the message as it is.
  }
  return message;
}
