## Responsive Design

### Mobile-First
Enforced by: review

Every App must work on a phone and on a desktop browser. Start with mobile layout and progressively enhance for larger screens.

### Standard Breakpoints
Enforced by: review

Use consistent breakpoints (mobile, tablet, desktop) across the application.

### Fluid Layouts
Enforced by: review

Use percentage-based widths and flexible containers that adapt to screen size.

### Relative Units
Enforced by: review

Prefer rem/em over fixed pixels for better scalability.

### Cross-Device Testing
Enforced by: review

Test across multiple screen sizes to ensure a balanced experience.

### Touch-Friendly
Enforced by: review

Size tap targets appropriately (minimum 44x44px) for mobile users.

### Mobile Performance
Enforced by: review

Optimize images and assets for mobile network conditions.

### Readable Typography
Enforced by: review

Maintain readable font sizes across all breakpoints.

### Content Priority
Enforced by: review

Show the most important content first on smaller screens.

## Project Responsive Patterns

### Phone vs desktop is `md` (768px)
Enforced by: review

The App shell switches between bottom and top nav at Tailwind's `md`; screens that change layout for phones use the same breakpoint. When the layout has to differ in the component tree, not just in CSS (e.g. the CV editor's Edit/Preview tabs vs resizable panels, `EditorLayout` in `cv-ui`), read `matchMedia('(min-width: 768px)')` through `useSyncExternalStore` and default to desktop when `matchMedia` is missing. Specs stub `matchMedia` with `vi.stubGlobal` to render the phone layout.

### 44px tap targets below `md`
Enforced by: review

Grow small controls on phones only and keep each control's existing desktop size from `md` up: `h-11 md:h-8` for a `size="sm"` button, `h-11 md:h-9` for inputs and default buttons, `size-11 md:size-<current>` for icon buttons, `min-h-11 md:min-h-0` for rows such as options or tabs. An App UI lib keeps these strings as named constants in one module (CV: `cv-ui`'s `touch.ts`); shared libs (`AppShell`, `ThemeToggle`, `UserMenu`) write them inline, since they can't import an App lib. Controls revealed on hover (`opacity-0` until hovered) stay visible below `md`, since a touch screen has no hover, and stay in the Tab order with `focus-visible:opacity-100`.

### Phone-only tweaks to printable content use `max-sm:`
Enforced by: lint (@nx/workspace-class-name-bans for `break-all`) | review

Content that is also printed (the CV document) changes for phones with `max-sm:` variants only. An A4 print page is wider than `sm`, so print and PDF output are untouched, and the App's print CSS, which overrides plain classes such as `.text-xs` and `.p-8`, keeps matching. Wrap long URLs and emails with `wrap-break-word`, not `break-all`, which also splits URLs that would fit on their own line. Inside a flex row, add `min-w-0` to the text and `shrink-0` to any icon, since `overflow-wrap` does not lower a flex item's minimum width.
