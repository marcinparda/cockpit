# cv-ui

Presentational CV components.

| Component              | Purpose                                                                          |
| ---------------------- | -------------------------------------------------------------------------------- |
| `CVEditorPanel`        | Section tabs + section editors, preset picker, Save/Reset                        |
| `CVPreview`            | Live CV on a white page with Export PDF (`react-to-print`)                       |
| `NewPresetModal`       | Name/description form with slug preview (shared `AlertDialog`)                   |
| `UnsavedChangesDialog` | Confirm discarding unsaved changes on preset switch (shared `AlertDialog`)       |
| `CVSkeleton`           | CV-shaped placeholder while the user loads                                       |

Internal building blocks (not exported): `document/` (the CV sections and `CVDocument`), `editor/sections/` (one editor per section, plus `SectionControls.tsx` and the dnd-kit `SortableList.tsx`), `presets/PresetDropdown`, `editor/PanelHeader`.

Tags: `scope:cv`, `type:ui`. Pure: imports only `type:ui` and `type:util` libs, never data-access ([ADR 0005](../../../../docs/adr/0005-ui-libs-are-pure-in-every-scope.md)). CV types come from `cv-util`.

## Running unit tests

Run `nx test cv-ui`.
