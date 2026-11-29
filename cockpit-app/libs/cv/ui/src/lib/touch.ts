/**
 * Phone tap targets: below md each control grows to 44px and keeps its
 * compact desktop size from md up (docs/standards/frontend/responsive.md).
 */

/** A `size="sm"` button. */
export const TOUCH_BUTTON_CLASS = 'h-11 md:h-8';

/** An input or a default-size button (`h-9` on desktop). */
export const TOUCH_DEFAULT_CLASS = 'h-11 md:h-9';

/** An icon button whose desktop size is `size-8`. */
export const TOUCH_ICON_CLASS = 'size-11 md:size-8';

/** A row-like target such as a list option or a drag grip. */
export const TOUCH_ROW_CLASS = 'min-h-11 md:min-h-0';

/** A `TabBar`'s tabs (passed as the tab list's `className`). */
export const TOUCH_TABS_CLASS = '[&>button]:min-h-11 md:[&>button]:min-h-0';
