import {
  ErrorsInstrumentation,
  initializeFaro,
  InternalLoggerLevel,
  type Transport,
} from '@grafana/faro-web-sdk';
import { TracingInstrumentation } from '@grafana/faro-web-tracing';
import { routeOf, scrubDeep, scrubText } from './scrub';
import type { ErrorSink } from './sink';

export interface FaroClientConfig {
  app: string;
  version: string;
  /** The Faro receiver's collect URL. */
  collectorUrl: string;
  /** Trace headers go to this origin only. */
  apiUrl: string;
  /** Replaces the collector; tests pass a fake one. */
  transports?: Transport[];
}

/**
 * Starts the Faro Web SDK: unhandled errors and promise rejections, and a trace for every request to the API.
 * No console capture, web vitals, page views or sessions' behaviour: errors and traces only.
 * Returns the sink the shared logger and the React handlers report to.
 */
export function startFaro(config: FaroClientConfig): ErrorSink {
  const faro = initializeFaro({
    app: { name: config.app, version: config.version },
    ...(config.transports
      ? { transports: config.transports }
      : { url: config.collectorUrl }),
    instrumentations: [
      new ErrorsInstrumentation(),
      new TracingInstrumentation({
        instrumentationOptions: {
          propagateTraceHeaderCorsUrls: [
            new RegExp(`^${escapeRegExp(origin(config.apiUrl))}(/|$)`),
          ],
        },
      }),
    ],
    ignoreUrls: [config.collectorUrl],
    internalLoggerLevel: InternalLoggerLevel.OFF,
    isolate: true,
    beforeSend: (item) => ({
      ...item,
      payload: scrubDeep(item.payload),
      meta: {
        ...scrubDeep(item.meta),
        page: undefined,
        view: {
          name: routeOf(
            typeof window === 'undefined' ? '/' : window.location.pathname,
          ),
        },
      },
    }),
  });

  return (message, error, context) => {
    const safeContext = context ? scrubDeep(context) : undefined;
    if (error instanceof Error) {
      faro.api.pushError(error, { context: safeContext });
    } else {
      faro.api.pushError(new Error(scrubText(message)), {
        context: safeContext,
      });
    }
  };
}

function origin(url: string): string {
  return new URL(url).origin;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}
