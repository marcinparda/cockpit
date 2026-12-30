import { environments } from '../environments/environments';
import { holdErrors, setErrorSink } from './sink';
import type { Transport } from '@grafana/faro-web-sdk';

export interface ErrorReportingConfig {
  /** The Faro receiver's collect URL; empty turns reporting off. */
  collectorUrl: string;
  /** Trace headers go to this origin only. */
  apiUrl: string;
  version: string;
  /** Replaces the collector; tests pass a fake one. */
  transports?: Transport[];
}

function defaultConfig(): ErrorReportingConfig {
  return {
    collectorUrl: environments.faroUrl,
    apiUrl: environments.apiUrl,
    version: import.meta.env['VITE_APP_VERSION'] || 'unknown',
  };
}

/**
 * The shared App setup for error reporting (docs/deployment/OBSERVABILITY.md): call it once, first thing in an
 * App's `main.tsx`. Unhandled errors and promise rejections, errors passed to the shared logger and React render
 * errors reach Grafana with the App, its version and the route; requests to the API share a trace with it.
 *
 * With no collector configured (development, tests) nothing loads. The SDK loads on demand, out of the main chunk,
 * and a failure to load or start it is swallowed: the App behaves the same.
 */
export async function startErrorReporting(
  app: string,
  config: ErrorReportingConfig = defaultConfig(),
): Promise<void> {
  if (!config.collectorUrl && !config.transports) return;
  holdErrors();
  try {
    const { startFaro } = await import('./faroClient');
    setErrorSink(startFaro({ ...config, app }));
  } catch {
    setErrorSink(null);
  }
}
