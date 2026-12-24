# meeple

React 19 App with helpers for board game nights, made for one phone on the table. Part of the `cockpit-app` Nx monorepo (`apps/meeple/`). Term definitions: [`CONTEXT.md`](../../../CONTEXT.md) (**Meeple**, **Helper**). Spec: issue #433.

- **Port**: 4209 (prod container `meeple`, image `ghcr.io/marcinparda/cockpit-meeple:latest`, `meeple.parda.me`)
- **Access**: any logged-in User, no Permission. Its Dashboard Tile (key `meeple`, icon `dices`, migration `1b7d9e4a6c20`) has neither Permission nor Role. Meeple calls no API of its own, only the shared authentication endpoints (`apiPaths: []`).
- **Deployment**: independent Docker container (pinned `nginx` Alpine, SPA fallback), `linux/arm64`, 32m memory limit (`FRONTEND_MEMORY` in `deploy-apps.sh`). Before the first deploy: [first deployment](#first-deployment).
- **Layout**: `App` wraps a `BrowserRouter` around `MeepleGate`, then the router and `AppLayout` (shared `AppShell` with Home and Settings in its nav). Code split like [habits](../habits/README.md): `libs/meeple/ui` (`HelperGrid`, `SettingsView`, the Turn timer views, pure) and `libs/meeple/feature` (`MeepleGate`, `HomePage`, `SettingsPage`, `TurnTimerPage`, `useSettings`, the `helpers` registry).

## Home screen and helpers

`HomePage` shows a grid of cards: one per entry of `helpers` (`libs/meeple/feature/src/lib/helpers.tsx`), then Settings. Adding a helper means adding one entry there and its route in `apps/meeple/src/app/router.tsx`; a helper that isn't built isn't listed. The grid is not made of Tiles (those belong to the Dashboard).

## Turn timer

Route `/timer`, the first Helper. Setup asks for 2 to 8 players (4 by default, named Player 1, Player 2, ...), with editable names, colours (tap the swatch), order (up and down) and the starting player; the optional limit per turn, in seconds, is off by default. Playing shows one card per player on a single screen, with the active one marked by a thick border, a larger clock and the words "Your turn" (not by colour alone).

- A tap anywhere outside the controls ends the turn and starts the next clock. Controls: Pause and Resume (taps are ignored while paused), Undo (takes back the last tap and restores the times as they were just before it; it can be repeated), Skip (passes the active player's turn without counting it as a turn; the time spent still counts), End game.
- When the limit runs out, the phone rings once (a short beep, silent when Settings has sound off) and the clock keeps counting.
- The game (`libs/meeple/feature/src/lib/timer/game.ts`, plain data) derives every time from timestamps, not from counted ticks, so a locked phone or a background tab keeps the times right. It is stored in `localStorage` (`meeple.timer`) on every change, so closing and reopening the App brings it back; "New game" on the summary clears it.
- The screen is kept on with the Screen Wake Lock API while a game runs, where the browser supports it, and is requested again when the App returns to the foreground.
- Ending the game shows each player's total time and average turn (total over counted turns).

## Settings

Kept on the phone in `localStorage` (`meeple.settings`), no API: sound on or off (on by default). Settings also shows the App's version, the short commit SHA the build ran on (`__APP_VERSION__`, `dev` outside CI).

## Session and offline

- **`MeepleGate`** replaces `RequireUser`. It remembers the User's email (`meeple.user-email`) after a successful check. A missing network, or a session that expired, never interrupts a screen that is a helper (any path other than `/` and `/settings`); the User carries on with the remembered email. On `/` and `/settings` an expired session sends to Login (which returns to Meeple), and the login is checked again on arriving there and when the network returns. Without a remembered email an expired session sends to Login on any path; without a network and no remembered email Meeple says it is offline.
- **Service worker** (`apps/meeple/pwa.mts`, a Vite plugin that emits `sw.js` at build time; the dev server has none): installs a cache holding every file of the build, serves files cache-first and falls back to the cached shell for pages when the network fails. The cache name carries a hash of the build's file list: a new version installs next to the old one, takes over at once (`skipWaiting`, `clients.claim`) and deletes the old cache, so the User never clears data. An open page keeps running its old code until it reloads.
- **Install**: `manifest.json` (standalone, icons) and the Apple meta tags in `index.html` let the App be added to the home screen.

## First deployment

What the maintainer sets before deploying the API (the API fails listing Tiles when the Tile's URL is missing):

1. `TILE_URLS` must hold `"meeple":"https://meeple.parda.me"`. It is in `deployment-scripts/deploy-api.sh`, so it ships with the deploy.
2. `CORS_ORIGINS` (GitHub secret) must include `https://meeple.parda.me`.
3. A Cloudflare Tunnel public hostname `meeple.parda.me` → `http://localhost:4209`, and a DNS record for it (see [production stack](../../deployment/PRODUCTION_STACK.md)).
4. Run the API migrations (they add the Tile) before or with the App deploy.

## Journey tests

`make app-e2e APP=meeple` (`meeple-e2e`, `e2e` tier, phone size). It serves Meeple from its build, not the dev server, because only the build has the service worker: `NODE_ENV=development` keeps that build on the dev URLs. Journeys: `Open Meeple` (logs in, opens Meeple from its Tile, goes offline, opens it again), a logged-out visit landing on Login, and `Time a game` (three players tap through a round and see the summary; an accidental tap is undone).
