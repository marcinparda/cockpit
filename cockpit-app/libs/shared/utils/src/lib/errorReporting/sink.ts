/**
 * Where the shared logger and the React root handlers hand errors over. It holds no reporting library, so the
 * logger stays small: the Faro SDK loads on demand (`startErrorReporting`) and registers itself here.
 * While it loads, errors wait (at most `MAX_PENDING`); when reporting is off they are dropped.
 */
export type ErrorSink = (
  message: string,
  error?: unknown,
  context?: Record<string, string>,
) => void;

const MAX_PENDING = 20;

let sink: ErrorSink | null = null;
let loading = false;
let pending: Array<Parameters<ErrorSink>> = [];

/** Report an error, if reporting is on or loading; otherwise it is dropped. */
export function reportError(...args: Parameters<ErrorSink>): void {
  if (sink) {
    try {
      sink(...args);
    } catch {
      // Reporting must never break the App.
    }
  } else if (loading && pending.length < MAX_PENDING) {
    pending.push(args);
  }
}

/** Reporting is about to load: keep errors until `setErrorSink`. */
export function holdErrors(): void {
  loading = true;
}

/** The loaded reporter, or null when it failed to load or is turned off. */
export function setErrorSink(next: ErrorSink | null): void {
  sink = next;
  loading = false;
  const waiting = pending;
  pending = [];
  for (const args of waiting) reportError(...args);
}
