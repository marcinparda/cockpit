# Web App errors and traces reach Grafana through Faro and a gated receiver

Enforced by: test (`cockpit-app/libs/shared/utils/src/lib/errorReporting/`, `cockpit-api/src/tests/common/test_request_traces.py`, `scripts/observability-smoke-test.sh`), script (`scripts/standards-checks/frontend-workspace`)

Part of #414, after [ADR 0016](0016-api-traces-in-tempo-linked-to-logs.md). Errors in the web Apps in production were lost: the shared logger did nothing outside development (#419).

## Decisions

- **The Apps behind login, and Login, report through the Grafana Faro Web SDK** to the Faro receiver of Alloy, which passes logs to Loki and traces to Tempo. parda.me and Storybook contain no reporting code; a standards check enforces it.
- **Reporting lives behind the shared logger and the shared App setup.** `startErrorReporting(app)` in each `main.tsx`, `logger.error` in production, and `reactErrorHandlers` on `createRoot` (React's `onCaughtError` and `onUncaughtError`, so an error boundary needs no wrapper). The SDK loads on demand into its own chunk (`vendor-faro`), so the main chunk and the bundle-size rule are untouched. With no collector configured, or when it is blocked or unreachable, nothing changes for the App.
- **Errors and traces only.** No console capture, web vitals, page views or session replay. Every string is scrubbed before sending (`scrub.ts`): query values, tokens and email addresses are removed, route identifiers become `:id`.
- **The browser's trace continues in the API.** Trace headers go only to the Cockpit API's origin. The API reads a valid `traceparent` and starts its request span in that trace, so the trace ID is still the request ID in the logs. The API's own outgoing calls still carry no trace context.
- **The receiver sits behind a gate.** Alloy's receiver answers a request from any origin and only withholds the CORS headers, so an nginx container (`faro-gate`, 32m) in front of it answers 403 to other origins, 413 to payloads over 64 KiB and 429 past 10 requests a second per client. An origin check does not stop forged requests: the limits are the real protection. The gate is the only endpoint of the stack besides Grafana that the internet reaches, through a Cloudflare Tunnel hostname the maintainer adds.
- **Source maps come from the build, never from a URL in a payload.** Alloy's `download` is off, because downloading from addresses named in telemetry would let a client make Alloy send requests anywhere. The builds emit hidden source maps, nginx in each App answers 404 for `*.map`, and `deploy-apps.sh` copies the maps from the image to the Pi, where Alloy reads them.

## Considered options

- **Faro's receiver alone, trusting its CORS setting**: rejected, it doesn't reject other origins.
- **Letting Alloy download source maps**: rejected, server-side request forgery.
- **A `ReportingErrorBoundary` component in each App**: rejected, React's root handlers cover caught and uncaught errors in one place and keep the App's rendering the same.

## Consequences

- One more container on the Pi and one more public hostname.
- Source maps pile up on the Pi's disk; maps older than 30 days are removed at each deploy.
- Apps built without `VITE_APP_VERSION` (local, PR builds) report version `unknown`.
