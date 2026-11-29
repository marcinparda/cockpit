# cv-ui

Presentational CV components.

| Component              | Purpose                                                                          |
| ---------------------- | -------------------------------------------------------------------------------- |
| `EditorLayout`         | Editor + preview: resizable panels from `md` (768px) up, Edit/Preview tabs below |
| `CVEditorPanel`        | Section tabs + section editors, preset picker, Save/Reset                        |
| `CVPreview`            | Live CV on a white page with Export PDF (`react-to-print`)                       |
| `NewPresetModal`       | Name/description form with slug preview (shared `AlertDialog`)                   |
| `UnsavedChangesDialog` | Confirm discarding unsaved changes on preset switch (shared `AlertDialog`)       |
| `CVSkeleton`           | CV-shaped placeholder while the user loads                                       |

Internal building blocks (not exported): `document/` (the CV sections and `CVDocument`), `editor/sections/` (one editor per section, plus `SectionControls.tsx` and the dnd-kit `SortableList.tsx`), `presets/PresetDropdown`, `editor/PanelHeader`, and `touch.ts` (44px tap-target class constants).

Phones: below `md` every editor control is a 44px tap target (`h-11 md:h-8` and similar). The CV document changes only below `sm` (`max-sm:` variants: stacked title/date rows, larger list text, wrapping links), so print and Export PDF on an A4 page, which is wider than `sm`, look the same as before.

Tags: `scope:cv`, `type:ui`. Pure: imports only `type:ui` and `type:util` libs, never data-access ([ADR 0005](../../../../docs/adr/0005-ui-libs-are-pure-in-every-scope.md)). CV types come from `cv-util`.

## Running unit tests

Run `nx test cv-ui`.
