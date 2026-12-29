import { environments } from './environments/environments';
import { reportError } from './errorReporting/sink';

/**
 * The shared logger. In development it writes to the console; in production it stays silent there, and `error`
 * reports to Grafana (docs/deployment/OBSERVABILITY.md). Only the message and an `Error` argument are reported,
 * never other arguments: they may hold content. `debug` and `warn` are never reported.
 */
export const logger = {
  debug: (message: string, ...args: unknown[]) => {
    if (['development'].includes(environments.mode)) {
      console.log(`[DEBUG] ${message}`, ...args);
    }
  },
  warn: (message: string, ...args: unknown[]) => {
    if (['development'].includes(environments.mode)) {
      console.warn(`[WARNING] ${message}`, ...args);
    }
  },
  error: (message: string, ...args: unknown[]) => {
    if (['development'].includes(environments.mode)) {
      console.error(`[ERROR] ${message}`, ...args);
    }
    if (environments.mode === 'production') {
      reportError(
        message,
        args.find((arg) => arg instanceof Error),
      );
    }
  },
};
