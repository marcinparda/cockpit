# meeple

React 19 App with helpers for board game nights, made for one phone on the table. Part of the `cockpit-app` Nx monorepo (`apps/meeple/`). Term definitions: [`CONTEXT.md`](../../../CONTEXT.md) (**Meeple**, **Helper**). Spec: issue #433.

- **Port**: 4209 (prod container `meeple`, image `ghcr.io/marcinparda/cockpit-meeple:latest`, `meeple.parda.me`)
- **Access**: any logged-in User, no Permission. Its Dashboard Tile (key `meeple`, icon `dices`, migration `1b7d9e4a6c20`) has neither Permission nor Role. Only the Narrator calls an API of its own (`cockpit-api/src/services/meeple`), besides the shared authentication endpoints; managing it needs the `meeple` Permission, listening only a session ([ADR 0018](../../adr/0018-listening-needs-only-a-session.md)).
- **Deployment**: independent Docker container (pinned `nginx` Alpine, SPA fallback), `linux/arm64`, 32m memory limit (`FRONTEND_MEMORY` in `deploy-apps.sh`). Before the first deploy: [first deployment](#first-deployment).
- **Layout**: `App` wraps a `BrowserRouter` around `MeepleGate`, then the router and `AppLayout`, which lays every screen on the play mat (see [Look](#look-on-the-table)). Meeple does not use the shared `AppShell`. Code split like [habits](../habits/README.md): `libs/meeple/ui` (the table parts, `HelperTable`, `SettingsView`, the Turn timer, Dice, Spy and Narrator views, pure), `libs/meeple/data-access` (the Narrator's zod schemas, endpoints and TanStack Query hooks, plus `/testing` mock factories) and `libs/meeple/feature` (`MeepleGate`, `HomePage`, `SettingsPage`, `TurnTimerPage`, `DicePage`, `SpyPage`, `NarratorPage`, `useSettings`, the `helpers` registry).

## Look: On the table

The maintainer chose this look in #463 (prototype source at commit `79abb50` of `prototypes/meeple`). The phone is a play mat seen from above, and helpers are the things lying on it. Meeple may look different from the other Cockpit Apps. There is no header, bottom navigation, User menu or theme toggle (logging out is done in Cockpit), and one fixed set of colours, the same in light and dark mode (the `dark` class is never set).

Reusable parts in `libs/meeple/ui/src/lib/table/`, for the helpers to come (Dice, Spy, Narrator):

- `Mat`: the full-screen teal mat; `AppLayout` renders every route inside it. The mat fills the whole screen, but what lies on it (the tabs, sheets and helpers) stays within 1920px and is centred, as wide as the other Apps' header and content (`AppShell`).
- `PaperSheet` (a sheet of paper with a title) and `TableTab` (the wooden "Table" tab back to the home screen): for forms, lists and summaries.
- `WoodButton`, `WoodLink`, `WoodAnchor` (and `woodClass`): the wooden buttons.
- `art.tsx`: the objects' flat vector art (`HourglassArt`, `MeepleArt`) and the hexagons printed on the mat.

The fonts are the prototype's: Almendra for titles and the medal's time, Alegreya Sans for the rest. They come from `@fontsource` and are part of the build, so they work offline.

Colours: the palette is defined once as theme tokens in `apps/meeple/src/styles.css` (`@theme static`), named by material or role (`felt`, `paper`, `ink`, `wine`, `brass`, `signal`), plus named shadows (`shadow-wood-button`). Components use the tokens as classes (`bg-wine`, `text-ink`) and the SVG art reads them as `var(--color-…)`; never write a raw hex colour in a component. Colours a CSS class cannot reach (the dice on a canvas and in 3D, the player colours, which are data) live in `libs/meeple/ui/src/lib/palette.ts`.

Everything fits a 360 × 640 screen (a long form such as the setup with 8 players scrolls on the mat), and the medal's turning is switched off for reduced motion.

## Home screen and helpers

`HomePage` lays the helpers as objects on the mat, each with a wooden label: one per entry of `helpers` (`libs/meeple/feature/src/lib/helpers.tsx`: route, title, art, where it lies in percent of the screen, size, turn), then Settings (a meeple pawn). Each is a link. Adding a helper means adding one entry there and its route in `apps/meeple/src/app/router.tsx`; a helper that isn't built isn't shown. The objects are not Tiles (those belong to the Dashboard).

## Turn timer

Route `/timer`, the first Helper. Setup is a paper sheet with a wooden Start button. It asks for 2 to 8 players (4 by default, named Player 1, Player 2, ...), with editable names, colours (tap the swatch), order (up and down) and the starting player; the optional limit per turn, in seconds, is off by default. Playing seats the players around the edge of the screen (2 to 8, clockwise from the bottom, up to three on the left and right edges), each clock turned to face its player. A round wooden medal in the middle shows the active player's name (or "Paused") and the active turn's time (and the limit, when set), points at the active player and turns to face them; the active player's seat has a thick light outline and the words "Your turn" (not colour alone). The medal's ring turns red once the limit has run out. The summary is a paper sheet.

- A tap anywhere outside the controls ends the turn and starts the next clock. Controls: Pause and Resume (taps are ignored while paused), Undo (takes back the last tap and restores the times as they were just before it; it can be repeated), Skip (passes the active player's turn without counting it as a turn; the time spent still counts), End game.
- When the limit runs out, the phone rings once (a short beep, silent when Settings has sound off) and the clock keeps counting.
- The game (`libs/meeple/feature/src/lib/timer/game.ts`, plain data) derives every time from timestamps, not from counted ticks, so a locked phone or a background tab keeps the times right. It is stored in `localStorage` (`meeple.timer`) on every change, so closing and reopening the App brings it back; "New game" on the summary clears it.
- The screen is kept on with the Screen Wake Lock API while a game runs, where the browser supports it, and is requested again when the App returns to the foreground.
- Ending the game shows each player's total time and average turn (total over counted turns).

## Dice

Route `/dice`, the second Helper. Setup is a paper sheet: Catan or another two-dice game; for Catan the expansion **Cities & Knights** (adds the event die); and a Fair dice switch (on by default). The last choice is remembered. Rulebooks checked: Seafarers rolls the same two dice, and so does Traders & Barbarians, apart from its Event Cards variant, where an event deck replaces the dice; that variant is not supported (not a dice roll).

- **Fair dice** draw from a bag of the 36 ordered combinations of the yellow and the red die, without putting them back; when 12 are left, the bag is reset to 36. The **event die** (three ships, and a yellow, a blue and a green gate) draws from its own bag of 12 (each face twice), reset when 4 are left. With the switch off, every die is an ordinary random one. The logic is plain data (`libs/meeple/feature/src/lib/dice/rolls.ts`, `roll(game, random)` takes the source of randomness).
- A tap rolls: the result is drawn and stored at once (a roll can't be undone or redone), the dice are thrown and taps in that time do nothing (see 3D below; flat dice tumble for 0.7 s). Then the dice and their sum are shown large, with 7 highlighted (inverted colours and the word "seven" for assistive technology). Below: the last 10 rolls and a chart with the count of every sum.
- The dice are drawn for this project. They are told apart without colour: the yellow die has square corners and dark pips, the red die is round with white pips, and the event die shows a ship or a gate with its name written on it. The same look is used in 3D.
- **3D throw** (#437): with WebGL and without the system's reduced-motion setting (`canUse3D` in `libs/meeple/ui/src/lib/dice3d/support.ts`), the dice roll across the table in three.js and stop on the result that was already drawn (the animation only ever lands on it: `restOrientation` puts the drawn face on top, tested in `orientation.spec.ts`). A throw takes under 2 s. Three styles, **Wood**, **Resin** and **Ink**, chosen with one wooden button of three parts (`DiceStyleButton`, a radio group, not a select); the choice is kept in `meeple.dice` as `style`, and changing it only redraws the last roll. Without WebGL or with reduced motion (or if the table fails to start) the flat dice and the 0.7 s tumble are used and no style button is shown. The 3D code (`three`, ~545 kB, ~136 kB gzipped) is its own chunk (`DiceTable3D`), fetched only when the Dice screen shows, and the service worker caches it with the rest of the build, so it works offline after the first visit.
- The bag, event bag, last rolls and counts are stored in `localStorage` (`meeple.dice`) with the last setup. "New game" returns to setup.

## Spy

Route `/spy`, the third Helper. Setup is a paper sheet: the number of players (3 or more, no upper limit; +/- buttons or typing), the number of spies (1 by default, up to fewer than half of the players: `maxSpies(n) = ceil(n/2) - 1`; a bigger number shows "At most N spies with M players." and disables Start), the word categories (all on by default, at least one), a switch that shows spies the word's category (off by default) and an optional discussion timer in minutes (empty = off). The last setup is remembered.

- The phone goes around: a **pass step** (nothing secret on screen, "Give the phone to Player N", button "I am player N") comes before every player. The role card shows the secret word, or "You are a spy", **only while it is held** (pointer, or Space/Enter) and hides when released, left or blurred. A spy is told neither how many spies there are nor who they are; with the hint on a spy also sees the word's category.
- The round is kept in `localStorage` (`meeple.spy`) at each step, but whether a role is on screen never is: closing and reopening the App lands on the pass step of the player whose turn it was.
- After the last player, the discussion names who starts (drawn). The optional timer counts down from a timestamp (right after a lock) and rings once, as the Turn timer does (silent when Settings has sound off). Reveal shows the word, its category and the spies; "New round" starts with the same settings, "Change settings" goes back to setup.
- About 200 Polish words in 8 categories (`libs/meeple/feature/src/lib/spy/words.ts`, 25 each). A word isn't drawn again until the chosen categories run out; then their words are free again (used words of other categories stay used). The logic (`round.ts`, `startRound(setup, used, random, now)`) is plain data and takes the source of randomness. The word list was written by an AI and awaits the maintainer's review.

## Narrator

Route `/narrator`, the fourth Helper (#439): the owner's recordings of a game, played in order, so that nobody has to be the narrator.

- **Games and recordings** (API `/api/v1/meeple/narrator/games`, tables `narrator_games` and `narrator_recordings`, `cockpit-api/src/services/meeple`). Games are shared by every User. A User with the `meeple` Permission (`create`, `update`, `delete`; migration `8d2f4a6c1b73` adds the tables, `fe9da23b6cc5` the Permissions and grants them to every Admin) sees the managing controls, each with its own action (`useNarratorAccess`): `create` adds a game and uploads several recordings at once (each recording is named after its file: the file name without its extension, trimmed and cut to 100 characters, or "Recording" when that is empty; renamed afterwards); `update` reorders recordings by dragging the grip at the left of each row (or with the keyboard: Space on the grip, arrows, Space), renames them with the pencil, and renames the game; `delete` deletes a recording with the trash button at the right of its row, or the game (with a confirmation). A reorder shows at once and goes back if the API refuses it. Without an action its controls are not shown and the API answers 403. Listing games and fetching audio need only a session (401 without; [ADR 0018](../../adr/0018-listening-needs-only-a-session.md)).
- **Accepted files**: audio only, up to **25 MB** each (`MAX_RECORDING_BYTES` in `storage.py`): the extension must be one of mp3, m4a, aac, wav, ogg, oga, opus, webm, flac, mp4, 3gp, and the file's first bytes must show that format's container (`formats.py`: MPEG/ADTS or ID3, MP4 `ftyp`, RIFF WAVE, Ogg, Matroska/WebM, FLAC). The type the browser sends is ignored, so audio arriving as `application/octet-stream` is accepted; the stored type comes from the extension. Anything else is rejected with 415 and a message ("Only audio files are accepted ..."), too large with 413; nothing is added. If writing the file fails, the recording is rolled back and any partial file removed. An `.mp4` or `.webm` with a video track passes: the container is not parsed further.
- **Durations**: before uploading, the browser reads each file's length (`measureDuration`, 5 s at most) and sends it as `duration_seconds` (optional form field, more than 0 and at most 6 hours, else 422); the API stores it in `narrator_recordings.duration_seconds`, null when the browser could not tell. The list shows it beside each recording.
- **Storage**: the audio is a file `<recording id><extension>` in `MEEPLE_RECORDINGS_PATH` (default `~/meeple/recordings` on the Pi, the same path inside the container), a bind mount that `deploy-api.sh` creates and chowns, so recordings survive a redeploy. The service writes and removes files with `asyncio.to_thread`, off the event loop. `backup.sh` archives it (`meeple_recordings_<date>.tar.gz`) and `restore.sh meeple-recordings` restores it ([operations](../../standards/backend/operations.md)). No audio file is committed; tests generate a tiny WAV.
- **Playing**: a game opens as a paper sheet (design `narrator.png`, without its maroon frame): the game's name, "Recording 1 of 6", the recording's name in large letters, a progress bar with "0:06 of 0:14", then icon-only Previous, a large round maroon Play/Pause, Replay and Next. Below, the recordings as plain rows with their lengths; the current one is bold maroon, and tapping a row plays it. Each recording stops at its end; the design's "Turn pages by itself" is left out on purpose, so the next one starts only when someone presses Next or taps it. The audio is fetched with the session's cookie and played from a blob. Pausing while a recording is still loading cancels it; Play after a recording failed to load loads it again.
- **No offline saving**: the owner dropped "Save on this phone" (2026-12-30), so the Narrator always plays from the API and needs a network. When the games cannot be loaded, the list says so and offers no new game.

## Settings

A paper sheet. Kept on the phone in `localStorage` (`meeple.settings`), no API: sound on or off (on by default). It also shows the App's version, the short commit SHA the build ran on (`__APP_VERSION__`, `dev` outside CI), and a wooden button to Cockpit.

## Session and offline

- **`MeepleGate`** replaces `RequireUser`. It remembers the User's email (`meeple.user-email`) after a successful check. A missing network, or a session that expired, never interrupts a screen that is a helper (any path other than `/` and `/settings`); the User carries on with the remembered email. On `/` and `/settings` an expired session sends to Login (which returns to Meeple), and the login is checked again on arriving there and when the network returns. Without a remembered email an expired session sends to Login on any path; without a network and no remembered email Meeple says it is offline.
- **Service worker** (`apps/meeple/pwa.mts`, a Vite plugin that emits `sw.js` at build time; the dev server has none): installs a cache holding every file of the build, serves files cache-first and falls back to the cached shell for pages when the network fails. The cache name carries a hash of the build's file list: a new version installs next to the old one, takes over at once (`skipWaiting`, `clients.claim`) and deletes the old cache, so the User never clears data. An open page keeps running its old code until it reloads.
- **Install**: `manifest.json` (standalone, icons) and the Apple meta tags in `index.html` let the App be added to the home screen.

## First deployment

What the maintainer sets before deploying the API (the API fails listing Tiles when the Tile's URL is missing):

1. `TILE_URLS` must hold `"meeple":"https://meeple.parda.me"`. It is in `deployment-scripts/deploy-api.sh`, so it ships with the deploy.
2. `CORS_ORIGINS` (GitHub secret) must include `https://meeple.parda.me`.
3. A Cloudflare Tunnel public hostname `meeple.parda.me` → `http://localhost:4209`, and a DNS record for it (see [production stack](../../deployment/PRODUCTION_STACK.md)).
4. Run the API migrations (they add the Tile and the Narrator's tables and Permissions) before or with the App deploy.
5. The recordings live in `~/meeple/recordings` on the Pi (`deploy-api.sh` creates the folder and chowns it to the container user, UID 1000); nothing to set. A different folder means exporting `MEEPLE_RECORDINGS_PATH` for `deploy-api.sh`, `backup.sh` and `restore.sh` yourself: the workflows don't pass it.

## Journey tests

`make app-e2e APP=meeple` (`meeple-e2e`, `e2e` tier, phone size). It serves Meeple from its build, not the dev server, because only the build has the service worker: `NODE_ENV=development` keeps that build on the dev URLs. Journeys: `Open Meeple` (logs in, opens Meeple from its Tile, goes offline, opens it again), a logged-out visit landing on Login, `Roll for Catan` (Cities & Knights rolls and shows in the history; closing the App keeps the history and counts), `Roll in 3D` (the dice stop on the sum; switching style is not a new roll; without WebGL the 2D dice show), `Play a round of Spy` (five players, everyone sees their role while holding the card, the reveal shows the word and the spy; too many spies show the allowed maximum), and `Time a game` (three players tap through a round and see the summary; an accidental tap is undone), and `Narrate a game` (the owner uploads two generated recordings and sees their lengths; the first plays and stops at its end, tapping the second in the list plays it, and dragging it up by keyboard keeps the new order after a reload; a file that is not audio shows an error and adds nothing).
