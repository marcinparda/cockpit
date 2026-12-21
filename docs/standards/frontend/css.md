## CSS

### Consistent Methodology
Enforced by: review

Stick to the project's chosen approach (Tailwind, BEM, CSS modules, etc.) across the entire codebase.

### Work With the Framework
Enforced by: review

Use framework patterns as intended rather than fighting them with excessive overrides.

### Design Tokens
Enforced by: review

Establish and document consistent values for colors, spacing, and typography.

### Minimize Custom CSS
Enforced by: review

Prefer framework utilities to reduce custom styling maintenance.

### Production Optimization
Enforced by: review

Use CSS purging or tree-shaking to remove unused styles.

## Project CSS Stack

### Prose Element Rules Beat Plain Utilities (Tailwind 4)
Enforced by: review

With `@tailwindcss/typography` on Tailwind 4, `.prose :where(hr)`-style rules land in the utilities layer after single utilities of equal specificity, so `<hr className="m-0">` inside `.prose` keeps the prose margins (in Tailwind 3 prose sat in the earlier components layer and lost). Mark such a utility important (`m-0!`) with a one-line comment. Source: `libs/parda-me/ui` (`ArchivePage`, `AboutPage`).

### Theming Prose in CSS, Not a JS Config
Enforced by: script (scripts/standards-checks/frontend-workspace)

Customize `@tailwindcss/typography` in the stylesheet, never through `@config` and a `tailwind.config` typography key. Put the overrides in `@utility prose { ... }`: Tailwind emits them right after the plugin's `prose` rules and before single utilities, so a `mt-1` on a prose element still wins. Set colours through the plugin's `--tw-prose-*` variables (the plugin's rules keep their place). Write other overrides with the plugin's selector shape, `& :where(p):not(:where([class~='not-prose'], [class~='not-prose'] *))`, for the same specificity. They now come after the plugin's relational rules (`h2 + *`, nested lists), so re-declare those for the elements you override. Source: `apps/parda-me/app/styles.css`.

### parda.me Dark Mode: `data-theme` on `<html>`, Media Query as Fallback
Enforced by: review

parda.me redefines Tailwind's `dark` variant (`@custom-variant dark` in `apps/parda-me/app/styles.css`) to match `<html data-theme="dark">`, or `prefers-color-scheme: dark` while `data-theme` is not `light`. The system setting therefore works with JavaScript off; an inline `<head>` script (`THEME_INIT_SCRIPT`) puts the saved `localStorage` choice on `<html>` before first paint, and the sun/moon toggle on the right of the `SiteLayout` header flips the theme on screen and saves it (with nothing saved the system decides). Style new parda.me UI with `dark:` utilities; inside `@utility`/`@layer base` rules use `@variant dark`, or write the two selectors out as `styles.css` does for borders. Mermaid is rendered twice at build time (`rehypeMermaidThemes`: `.mermaid-light`, `.mermaid-dark`) because a `<picture>` source cannot follow the toggle.

### Vite as Bundler for React Apps
Enforced by: review

React apps use Vite 6 bundler. Source: `nx.json` generators.

### Plain CSS as Default Style Format
Enforced by: lint (no-restricted-imports for CSS-in-JS libraries), script (scripts/standards-checks/frontend-workspace)

React components use plain CSS (not SCSS or CSS-in-JS). Source: `nx.json` style: css.

### Tailwind v4 CSS-Native Config
Enforced by: script (scripts/standards-checks/frontend-workspace)

React apps use Tailwind CSS v4 via `@tailwindcss/vite` plugin. No `tailwind.config.js` — config is CSS-native. Design tokens as CSS custom properties in `:root`/`.dark`. Source: `docs/standards/frontend/architecture.md`.
