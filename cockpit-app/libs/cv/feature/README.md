# cv-feature

`CVEditor`: the data-connected CV editor. Wires `useCVData` / `usePresets` (`cv-data-access`) to the `cv-ui` panels, side by side in resizable panels, and owns the preset-switch flow (unsaved-changes prompt, new preset). Fills its parent, so the App renders it in `AppShell` with `fillViewport`.

Tags: `scope:cv`, `type:feature`.

## Running unit tests

Run `nx test cv-feature`.
