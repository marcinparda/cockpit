# meeple-feature

Data-connected Meeple containers: the session gate (`MeepleGate`), the home screen (`HomePage`, fed by the `helpers` registry) and `TurnTimerPage`, `DicePage` (fair dice kept on the phone), `SpyPage` (the Spy game, its round kept on the phone, the Polish word list in `src/lib/spy/words.ts`) and `NarratorPage` (the owner's recordings of a game; games saved on the phone in `src/lib/narrator/offline.ts`, playback in `useNarratorPlayer`) and `SettingsPage` (settings kept on the phone). Only the Narrator calls the API, through `meeple-data-access`.

Adding a helper: add one entry to `helpers` (`src/lib/helpers.tsx`) and its route in the App's router. Helpers that aren't built aren't listed.

Tags: `scope:meeple`, `type:feature`. The Meeple App only routes to these pages.

## Running unit tests

Run `nx test meeple-feature`.
