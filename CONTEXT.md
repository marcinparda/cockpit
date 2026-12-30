# Cockpit

Self-hosted personal platform that consolidates tasks, finance, notes, habits, CV and AI-assisted workflows behind one login. Built for a single owner, with the user model deliberately kept multi-user-capable.

## Language

### Platform

**Cockpit**:
The whole platform: the API, all Apps and the external services they integrate.
_Avoid_: cockpit-app (as a name for the platform), the monorepo

**Dashboard**:
The App at `apps/cockpit`, the main entry point that shows Tiles linking to Apps and external services.
_Avoid_: cockpit app, main app

**Tile**:
One entry on the Dashboard that links to an App or an external service (e.g. Twodo, Actual budget). The API owns the catalog. Shown only when the User has the Tile's Permission or Role, if it requires one.
_Avoid_: app card, app (for a Tile that links to an external service), shortcut

**Favorite tile**:
A Tile the User has starred. Favorite tiles appear first on the Dashboard, and each User has their own on every device. A favorite outlives lost access: the Tile is hidden, and returns as a favorite when access comes back.
_Avoid_: pinned tile, starred app

**App**:
One independently deployed frontend under `apps/` (Dashboard, Login, CV, Store, Habits, Meeple, Year Goals, parda.me).
_Avoid_: frontend, project, site

**API**:
The Cockpit backend (`cockpit-api`): REST endpoints plus the MCP server.
_Avoid_: backend, server, cockpit-api (as a conceptual name)

**CV**:
The App that shows the owner's public CV to anonymous visitors and the private app to a logged-in user.
_Avoid_: portfolio

### Frontend libraries

**Shared UI**:
The lib `shared-react-ui` holding generic components used by two or more Apps. Pure: imports no data-access.
_Avoid_: component library, design system

**App shell**:
The shared frame around every App's pages: header (logo to the Dashboard, App name, nav, user area, theme toggle) plus a bottom nav on phones. `AppShell` is pure and lives in Shared UI; it takes the App name, nav items and user-area and actions slots. An App with one page or screen (Dashboard, Store, the CV editor) passes no nav items and gets no nav; the CV editor also fills the viewport. `RequireUser` and `UserMenu` (Shared feature) fill the user area. The public CV and Login render without the shell.
_Avoid_: layout (per-App), navbar

**App data-access**:
The lib `libs/<app>/data-access` holding one App's API layer: schemas, endpoints and query hooks. Only App feature imports it, never App UI.
_Avoid_: api folder, services

**App UI**:
The lib `libs/<app>/ui` holding presentational components used by one App. Pure like Shared UI; created only when the App needs it. Moves to Shared UI once a second App needs the component.
_Avoid_: components folder, local components

**App feature**:
The lib `libs/<app>/feature` holding data-connected containers of one App: they use data-access hooks and compose App UI and Shared UI. Created only when the App needs it. Unrelated to the Feature in a Permission.
_Avoid_: feature (bare), container lib, smart components

### Users and access

**Authentication**:
Proving who a user is via the Login App and cookie sessions. Distinct from OAuth, which is only one flow the API exposes for external clients.
_Avoid_: auth (in prose), OAuth (as a synonym)

**Session**:
A cookie-based login (HttpOnly session and refresh cookies) used by Apps.
_Avoid_: token (bare), JWT

**Magic link**:
A single-use sign-in link emailed to a User that creates a Session when opened, so a device can be logged in without typing or saving the password there. The same email carries a short code that logs in the device that asked, when the link is opened elsewhere. An alternative to the password in the Login App, not a replacement.
_Avoid_: login token, email token, passwordless (as a noun)

**Access token**:
An OAuth token issued to an external client (e.g. Claude) so it can call the MCP server. It is the only credential the MCP server accepts; there is no static API key. Stored only as a SHA-256 hash; its refresh token rotates on every use, and replaying a rotated one revokes the whole grant. Its User's Permissions decide what the Agent may do (`mcp` + `read` to connect, then a Feature/Action per MCP tool).
_Avoid_: token (bare), session

**Permission**:
A Feature and Action pair (e.g. `habits` + `read`; a Feature here is an API permission area, not an App feature lib) that a User is allowed to perform.
_Avoid_: access right, scope

**Role**:
A named bundle of Permissions. A User may also hold Permissions directly, outside any Role.
_Avoid_: group

### Knowledge

**Brain**:
The knowledge subsystem of Cockpit: the Vault plus the API tools and endpoints that read and write it.
_Avoid_: notes service, notes repo

**Vault**:
The Obsidian folder of Markdown files that the Brain operates on. Synced outside the app.
_Avoid_: brain folder, notes directory

**Note**:
One Markdown file in the Vault, with optional frontmatter (title, type, properties).
_Avoid_: page, document, file

**Note type**:
The free-string `type` in a Note's frontmatter (e.g. `concept`, `tool`, `person`, `source`). Not a closed set.
_Avoid_: category, kind

**Proactive note**:
A Note of type `context` or `reference`, which the `brain://notes` MCP resource surfaces to agents as standing background context.
_Avoid_: pinned note, system note

**Link**:
A `[[wikilink]]` from one Note to another, written either in frontmatter or in the body. Notes are the nodes of the Vault's graph; Links are what connect them.
_Avoid_: reference, backlink (a backlink is a Link seen from its target)

**Relation**:
What a Link means: the frontmatter key that holds it (e.g. `part_of`, `depends_on`). A Link in the body has the relation `body`.
_Avoid_: edge label, link type

**Edge**:
A Link in a frontmatter value; its key is its Relation.
_Avoid_: typed edge, property link

**Mention**:
A Link in the body of a Note. It records that one Note refers to another and nothing more.
_Avoid_: untyped edge, plain link

**Base relation**:
One of the four general Relations used before inventing anything new: `related` (mutual), `part_of`, `depends_on`, `sources`.
_Avoid_: core relation, default relation

**Specific relation**:
A Relation for a case a Base relation is too vague for (e.g. `instructor`, `recommended_by`, `evidence`). Used only once listed in the vocabulary.
_Avoid_: custom relation, ad hoc relation

**Relation vocabulary**:
The set of Relations allowed in the Vault, kept in the "Edges" section of the Vault's `README.md`, which is its single source of truth. A Relation not listed there is added there first.
_Avoid_: edge list, schema

### Meeple

**Meeple**:
The App with helpers for board game nights, made for one phone lying on the table or passed around. Open to every logged-in User without a Permission; installable on the home screen and usable offline after the first visit. Named after the small wooden pawn.
_Avoid_: board game app, game night app

**Helper**:
One tool inside Meeple (Turn timer, Dice, Spy, Narrator), shown as a card on Meeple's home screen next to Settings. Not a Tile: Tiles belong to the Dashboard. A Helper that isn't built isn't listed.
_Avoid_: mini-app, widget, tile (for a Meeple card)

### Habits

**Habit**:
A recurring behavior a User tracks, with a value type (`boolean`, `numeric`, `text`), a Schedule and a Streak mode.
_Avoid_: goal, routine

**Schedule**:
How often a Habit is due: once every N days (daily is 1, weekly 7, monthly 30). There is no "X times per week". The first Schedule starts on the day the Habit was created; changing it starts a new Schedule that day, and earlier Periods keep the old one.
_Avoid_: frequency, recurrence

**Period**:
One window of N consecutive days in a Habit's Schedule; the first starts on the Schedule's start day. A Period is completed when it holds at least one done Entry, on any of its days.
_Avoid_: time slot, interval, week (for a Period)

**Entry**:
One logged result of a Habit on a date. A boolean Entry is _done_ (`true`), _not done_ (`false`) or _not logged_ (no row); only _done_ counts as completion for Streaks and stats, so _not done_ and _not logged_ behave identically (a _not done_ in a Period still in progress does not break a Streak yet, though a Habit report already counts that Period as due). Numeric and text Entries always count as completion.
_Avoid_: log, check-in, completion

**Streak**:
The count of consecutive completed Periods of a Habit, governed by its Streak mode.
_Avoid_: chain, run

**Streak mode**:
How missed periods affect a Streak: `none` (no streak tracked), `hard` (any miss breaks it) or `soft` (a single missed Period between completed Periods is forgiven).
_Avoid_: strictness, difficulty

**Streak freeze**:
A date range the User marks for chosen Habits, with an optional reason, during which those Habits have no Entries and are neither due nor missed.
_Avoid_: pause, vacation mode, skip

**Archived habit**:
A Habit the User has put away without deleting it, from a given day on. It is hidden from daily use and no Period is due from that day, but its history stays and it still appears in Habit reports covering days before it.
_Avoid_: deleted habit, inactive habit

**Daily reminder**:
The single push notification a User may schedule per day, set in Settings as a time of day plus an IANA timezone (off until a time is chosen). Sent at most once per local day, and skipped when no Habit (non-archived) is due today, i.e. every Habit's current Period is already completed. Not per Habit.
_Avoid_: habit reminder, per-habit reminder, alarm

**Habit category**:
A user-defined grouping of Habits.
_Avoid_: tag, folder

**Habit report**:
The Habits App view that summarizes how a User's Habits went over a Report period, compared with the equal-length period before it.
_Avoid_: stats, statistics page

**Perfect day**:
A day on which every Habit whose Period covers it has that Period completed, judged on the whole Period. A Habit drops out for the day when its Period is frozen or it did not exist yet; a day no Habit covers is never perfect, and a day whose Period is still in progress becomes perfect only once it is completed.
_Avoid_: full day, 100% day

**Report period**:
The date range a Habit report covers, freely chosen and ending no later than today; defaults to the 1st of the current month through today.
_Avoid_: range, month (for a Report period)

**Preset habit**:
A built-in template that is copied into a User's own Habits. Not a live link.
_Avoid_: default habit, template habit

### Year Goals

**Year goal**:
Something a User wants to reach within one calendar year, of one Goal type. Unlike a Habit it has no Schedule or Streak: progress is recorded per month, never per day.
_Avoid_: habit, target (for the whole goal), resolution

**Goal type**:
How a Year goal is measured: _yearly counter_ (month amounts add up to a target for the year), _monthly goal_ (a target that starts from zero every month), _average_ (one value per month kept at least or at most at a target) or _step list_ (named steps to tick off; a one-off goal is a list with one step).
_Avoid_: value type (that is a Habit's), goal kind

**Month record**:
What a User noted for one Year goal in one month: an amount or an average, with an optional note. It can be changed at any time, also for past months.
_Avoid_: entry (that is a Habit's), log

**Starting amount**:
The part of a yearly counter that belongs to no month, such as progress made before the User began recording. It counts towards the total but isn't in the month history.
_Avoid_: offset, initial value

**Pace**:
How a yearly counter's total compares with an even spread of its target over the months from the goal's start month to December.
_Avoid_: trend, forecast

**Dropped goal**:
A Year goal the User has given up on, with an optional reason. It keeps its history.
_Avoid_: deleted goal, failed goal, archived goal

**Goal category**:
A User-defined grouping of Year goals (e.g. Sport), separate from Habit categories.
_Avoid_: tag, folder

### AI and integrations

**Agent**:
Any AI client acting on Cockpit through the MCP server (today Claude Code; could be Pi or others). Not a Cockpit component.
_Avoid_: assistant, bot, agent app

**MCP tool**:
A callable action the MCP server exposes to an Agent (e.g. `brain_create_note`, `vikunja_create_task`). Each declares one Permission, which the Agent's User must hold (Admins always do).
_Avoid_: function, endpoint

**MCP resource**:
Read-only data the MCP server exposes to an Agent (e.g. `brain://notes`).
_Avoid_: tool, endpoint

**Redis store**:
The key-value data kept in Redis and browsed through the Store App.
_Avoid_: store (bare), cache, KV store

**Langfuse**:
The observability service that the Claude Code Stop hook logs to, and that the MCP server traces every MCP tool call to; planned to feed Cockpit dashboards. It holds MCP and Claude Code traces only; the API's request traces go to Tempo.
_Avoid_: tracing, analytics

**Tempo**:
The trace store in Grafana's stack on the Pi. The API sends one trace per HTTP request through Alloy; its ID is the request ID in the logs. Not for MCP or Claude Code traces (Langfuse).
_Avoid_: tracing service

**Faro**:
The Grafana Web SDK the web Apps use to report unhandled errors, errors passed to the shared logger and traces to the Faro receiver in Alloy, behind the Faro gate; they land in Loki and Tempo. Reports carry no personal data. Not for user analytics, and parda.me and Storybook don't report.
_Avoid_: telemetry, analytics

**Hand back**:
A pickup run returning an issue to the owner: the bot unassigns itself, swaps the pickup label for a triage label and comments why.
_Avoid_: release (a release keeps the issue pickable for a later run)

**Handoff**:
The note a pickup run leaves on the issue when it hands it back: what was tried, where the run stopped and how the next run should continue.
_Avoid_: handover, run summary

**Eval**:
A repeatable set of Eval cases scored against an Agent, to measure how well it uses Cockpit (e.g. whether it picks the right MCP tool).
_Avoid_: test suite, benchmark

**Eval case**:
One request to an Agent together with what a correct response looks like (e.g. the MCP tool calls it should make, with their key arguments).
_Avoid_: test case, sample, example

**Grader**:
The check that scores an Agent's response to one Eval case: code, a judge model, or a human.
_Avoid_: assertion, scorer, judge (a judge model is one kind of Grader)

### External services

**Task**:
A unit of work stored in Vikunja. Cockpit holds no tasks itself.
_Avoid_: todo, ticket (reserved for GitHub issues)

**Project**:
A Vikunja grouping of Tasks.
_Avoid_: list, board

**Budget**:
The personal finances kept in Actual Budget (accounts, categories, payees, transactions), reached through the `actual-http-api` wrapper.
_Avoid_: finance, money

**Raspberry Pi**:
The single home host where all Cockpit containers and external services run.
_Avoid_: server, prod box

### Architecture checks

**Architecture audit**:
The scheduled AI review that compares the code with the `audit`-marked rules, the ADRs and the descriptive docs, and reports Drift findings. It never blocks a merge.
_Avoid_: code review, lint

**Drift finding**:
One gap between the docs and the code that the Architecture audit reports. Its kind is one of: code broke the rule, stale doc, or undocumented architecture choice.
_Avoid_: violation, bug

**Enforcement marker**:
The `Enforced by:` line on a rule or ADR, saying what guarantees it: lint, test, script, audit or review.
_Avoid_: tag, label

### Reservations demo

**Artificial user**:
A user of the reservations demo, created on demand in its gateway with only a name. It is not a Cockpit User and has no password or Permissions.
_Avoid_: demo account, test user

**Demo login**:
The signed, expiring token the demo's gateway issues when you log in as an artificial user. Unrelated to a Cockpit Session.
_Avoid_: session (that is Cockpit's), JWT

**Outbox**:
The table in which a demo service stores an event in the same transaction as the state change it describes; a relay publishes the stored events to RabbitMQ afterwards.
_Avoid_: event queue, message log

**Event contract**:
One version of a message that Reservations and Payments exchange, with a golden example in `reservations-demo/contracts/` that the publisher and the consumer both test against.
_Avoid_: schema, API

## Relationships

- Cockpit is built for one owner today; the User, Role and Permission model stays so multi-user remains possible.
- Every App authenticates through a Session created by the Login App; external Agents use an Access token instead.
- An Agent reaches the Brain, Tasks, Budget and CV only through MCP tools and MCP resources.
- Targets of an Edge are unrestricted: any Note type may point to any other.
- The Brain owns the Vault; Tasks, Projects and the Budget belong to external services, not the API.
- A Habit has many Entries and Streak freezes; a User's Habits may start from a Preset habit copy.
- An Eval runs each Eval case against an Agent several times and reports a pass rate per case; Graders decide each run's pass or fail. Evals report only and never gate a build.
- Claude Code sessions, local and in pickup runs, are logged to Langfuse by a Stop hook.
- An Eval runs each Eval case against an Agent several times and reports a pass rate per case; Graders decide each run's pass or fail. Evals report only and never gate a build.
- Every MCP tool call, from any client, is traced to Langfuse by the MCP server and written as a log line; a failed result carries the trace ID, so a Claude Code session links to the server's trace.
- Every API HTTP request is one trace in Tempo, with spans for its database, Redis and outgoing HTTP calls; the trace ID is the request ID in the logs, and Grafana links a log line to its trace and back. API spans never go to Langfuse and MCP traces never go to Tempo.
