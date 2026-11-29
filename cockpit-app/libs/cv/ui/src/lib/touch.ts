/**
 * Phone tap targets: below md each control grows to 44px and keeps its
 * compact desktop size from md up (docs/standards/frontend/responsive.md).
 */

/** A `size="sm"` button. */
export const TOUCH_BUTTON_CLASS = 'h-11 md:h-8';

/** An input or a default-size button. */
export const TOUCH_INPUT_CLASS = 'h-11 md:h-9';

/** A `TabBar`'s tabs (passed as the tab list's `className`). */
export const TOUCH_TABS_CLASS = '[&>button]:min-h-11 md:[&>button]:min-h-0';
