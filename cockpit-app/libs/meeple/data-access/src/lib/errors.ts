/**
 * The API's `detail` out of the error `fetcher` throws (`HTTP 415: Unsupported Media Type - {"detail":"..."}`),
 * or the error's own message when there is none.
 */
export function apiErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const json = message.slice(message.indexOf(' - ') + 3);
  try {
    const detail: unknown = JSON.parse(json).detail;
    if (typeof detail === 'string') return detail;
  } catch {
    // Not a JSON body: show the message as it is.
  }
  return message;
}
