# cv-util

CV types and pure helpers shared by `cv-data-access` and `cv-ui`, which can't import each other.

- **Types**: `CVData` and its sections (`cv.types.ts`), `Preset`, `PresetRegistry`, `SectionKey`, `CV_SECTIONS` (`preset.types.ts`).
- **Helpers**: `generateSlug`, `generateUniqueSlug` (preset ids).
- **Test-only entry point** `@cockpit-app/cv-util/testing`: `createCVDataMock`, `createHeaderDataMock`, `createPresetMock`.

Tags: `scope:cv`, `type:util`.

## Running unit tests

Run `nx test cv-util`.
