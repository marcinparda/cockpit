## Responsive Design

### Mobile-First
Every App must work on a phone and on a desktop browser. Start with mobile layout and progressively enhance for larger screens.

### Standard Breakpoints
Use consistent breakpoints (mobile, tablet, desktop) across the application.

### Fluid Layouts
Use percentage-based widths and flexible containers that adapt to screen size.

### Relative Units
Prefer rem/em over fixed pixels for better scalability.

### Cross-Device Testing
Test across multiple screen sizes to ensure a balanced experience.

### Touch-Friendly
Size tap targets appropriately (minimum 44x44px) for mobile users.

### Mobile Performance
Optimize images and assets for mobile network conditions.

### Readable Typography
Maintain readable font sizes across all breakpoints.

### Content Priority
Show the most important content first on smaller screens.

## Project Responsive Patterns

### Phone vs desktop is `md` (768px)
The App shell switches between bottom and top nav at Tailwind's `md`; screens that change layout for phones use the same breakpoint. When the layout has to differ in the component tree, not just in CSS (e.g. the CV editor's Edit/Preview tabs vs resizable panels, `EditorLayout` in `cv-ui`), read `matchMedia('(min-width: 768px)')` through `useSyncExternalStore` and default to desktop when `matchMedia` is missing. Specs stub `matchMedia` with `vi.stubGlobal` to render the phone layout.

### 44px tap targets below `md`
Grow small controls on phones only, keeping the compact desktop size: `h-11 md:h-8` for a `size="sm"` button, `size-11 md:size-9` for an icon button, `h-11 md:h-9` for inputs, `min-h-11 md:min-h-0` for rows such as options or tabs. Controls revealed on hover (`opacity-0` until hovered) stay visible below `md`, since a touch screen has no hover.

### Phone-only tweaks to printable content use `max-sm:`
Content that is also printed (the CV document) changes for phones with `max-sm:` variants only. An A4 print page is wider than `sm`, so print and PDF output are untouched, and the App's print CSS, which overrides plain classes such as `.text-xs` and `.p-8`, keeps matching. Wrap long URLs with `wrap-break-word`, not `break-all`, which also splits URLs that would fit on their own line.
