# CV Portfolio App

A React-based interactive CV editor and viewer. Authenticated users can edit their CV content through a split-panel interface, manage multiple CV presets (e.g. tailored for specific companies), and export to PDF. Unauthenticated users are redirected to a static PDF fallback.

Data is stored per-section in the Cockpit API Redis store (`base:cv:{section}`, `{preset}:cv:{section}`).

## Features

- **Split-panel editor** — live preview alongside editable sections (header, summary, skills, achievements, experience, education, projects, courses); on a phone (below 768px) Edit and Preview tabs instead, with 44px tap targets
- **Responsive CV document** — single column with readable text at 375px; print/PDF layout unchanged
- **CV presets** — create named variants (e.g. "Google", "Netflix") that inherit from base and only store sections you explicitly override
- **Preset dropdown** — switch between presets with unsaved-change warnings; selected preset reflected in `?preset=` URL param
- **PDF export** — prints current preset as `{preset-id}-cv.pdf` via `react-to-print`
- **App shell** — logged-in users see the editor inside the shared `AppShell` (App name "CV", logo to the Dashboard, `UserMenu`, theme toggle; no nav items, `fillViewport` so the panels scroll on their own)
- **Authentication gate** — redirects unauthenticated users to `parda.me/cv.pdf` (no shell)

## Preset inheritance model

- `base` is the source of truth for all sections
- A preset only stores sections explicitly edited in that preset (`{preset}:cv:{section}`)
- Unoverridden sections fall back to `base:cv:{section}` at fetch time
- Saving base invalidates all preset caches so inherited sections update immediately
- Creating a new preset from base starts empty (inherits everything); creating from another preset copies only that preset's explicit overrides

## Project structure

The App folder holds only providers and composition; everything else lives in the CV libs.

```
apps/cv/src/
├── main.tsx                        # Providers
└── app/
    ├── app.tsx                     # Auth gate: AppShell + CVEditor, or redirect to the PDF
    └── providers.tsx               # QueryClientProvider

libs/cv/
├── util/          # cv-util: CVData/Preset types, CV_SECTIONS, slug helpers; /testing mock factories
├── data-access/   # cv-data-access: useCVData, usePresets, store API calls, default CV content
├── ui/            # cv-ui: EditorLayout, CVEditorPanel, CVPreview, preset dialogs, CV document sections, section editors
└── feature/       # cv-feature: CVEditor (wires the hooks to the ui panels and dialogs)
```

## Redis key conventions

| Key                        | Content                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| `base:cv:{section}`        | Base CV section data                                                       |
| `{preset-id}:cv:{section}` | Preset override for a section                                              |
| `registry:cv:presets`      | `Preset[]` — preset list (archived presets included, filtered client-side) |

Seed `registry:cv:presets` with `[]` on first run if the key doesn't exist.

## Development

```bash
nx serve cv        # Start dev server
nx build cv        # Production build
nx typecheck cv    # Type check
nx lint cv         # Lint
```
