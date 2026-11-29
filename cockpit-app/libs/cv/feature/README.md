# cv-feature

`CVEditor`: the data-connected CV editor. Wires `useCVData` / `usePresets` (`cv-data-access`) to the `cv-ui` panels inside `EditorLayout` (side by side on a desktop, Edit/Preview tabs on a phone), and owns the preset-switch flow (unsaved-changes prompt, new preset). Fills its parent, so the App renders it in `AppShell` with `fillViewport`.

Tags: `scope:cv`, `type:feature`.

## Running unit tests

Run `nx test cv-feature`.
