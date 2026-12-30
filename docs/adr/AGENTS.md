# docs/adr/

Architecture Decision Records: hard-to-reverse, surprising-without-context decisions that were a real trade-off. Format: see the `domain-modeling` skill's `ADR-FORMAT.md`. Number sequentially: `0001-short-title.md`. Created lazily by `/grill-with-docs` and `/domain-modeling`.

## Index

- [`0018-listening-needs-only-a-session.md`](0018-listening-needs-only-a-session.md): listing the Meeple Narrator's games and fetching a recording need only a session; changing them needs the `meeple` Permission.
- [`0017-web-app-errors-reported-through-faro.md`](0017-web-app-errors-reported-through-faro.md): the web Apps report errors and traces through Faro to a gated Alloy receiver; the browser's trace continues in the API; source maps come from the build and stay private.
- [`0016-api-traces-in-tempo-linked-to-logs.md`](0016-api-traces-in-tempo-linked-to-logs.md): the API pushes request traces to Alloy and on to Tempo (14 days); the trace ID is the request ID, linked to logs both ways in Grafana; Langfuse stays separate.
- [`0015-metrics-pushed-to-prometheus-through-alloy.md`](0015-metrics-pushed-to-prometheus-through-alloy.md): the API pushes OTLP metrics to Alloy, which also reads the Pi and the containers and writes to Prometheus (30 days); one provisioned Grafana dashboard.
- [`0014-logs-in-grafana-loki-alloy.md`](0014-logs-in-grafana-loki-alloy.md): container logs go through Alloy to Loki (14 days) and are read in Grafana, the only one reachable.
- [`0013-reservations-demo-is-a-separate-undeployed-project.md`](0013-reservations-demo-is-a-separate-undeployed-project.md): the reservations demo is its own top-level folder with its own login and databases, separate from Cockpit's Login and Permissions, and runs locally only.
- [`0012-streak-freezes-replace-entries-and-freeze-whole-periods-only.md`](0012-streak-freezes-replace-entries-and-freeze-whole-periods-only.md): a Streak freeze is a date range over Habits; a frozen day is neither due nor missed, and only whole Periods freeze.
- [`0011-habit-schedules-are-every-n-days-periods.md`](0011-habit-schedules-are-every-n-days-periods.md): a Habit's Schedule is one "once every N days" rule; Periods are N-day windows from the Schedule start, shared by streaks, reminders and reports.
- [`0010-parda-me-prerendered-react-router.md`](0010-parda-me-prerendered-react-router.md): parda.me is React Router 7 framework mode with `ssr: false` + `prerender`, served as static files by nginx with a real 404; the other Apps stay SPAs.
- [`0009-mcp-tool-calls-traced-to-langfuse.md`](0009-mcp-tool-calls-traced-to-langfuse.md): every MCP tool call leaves a Langfuse trace and a log line; one error shape; partial results; the server trace ID in `details.trace_id` (failures) and `_meta.trace_id` (successes).
- [`0008-pr-media-via-user-attachments.md`](0008-pr-media-via-user-attachments.md): PR evidence clips are `user-attachments` videos uploaded with `gh pr comment --attach`; GIFs on an orphan `pr-media` branch are the fallback.
