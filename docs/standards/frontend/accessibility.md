## Accessibility

### Semantic HTML
Enforced by: review

Use appropriate elements (nav, main, button) that convey meaning to assistive technologies.

### Keyboard Navigation
Enforced by: lint (jsx-a11y recommended)

Make all interactive elements accessible via keyboard with visible focus indicators.

### Color Contrast
Enforced by: review

Maintain 4.5:1 contrast for normal text; don't rely solely on color to convey information.

### Alt Text and Labels
Enforced by: lint (jsx-a11y recommended)

Provide descriptive alt text for images and labels for form inputs.

### Screen Reader Testing
Enforced by: review

Verify all views work with screen readers.

### ARIA When Needed
Enforced by: lint (jsx-a11y recommended)

Use ARIA attributes to enhance complex components when semantic HTML isn't enough.

### Heading Structure
Enforced by: review

Use heading levels (h1-h6) in proper order for clear document outline.

### Focus Management
Enforced by: review

Manage focus appropriately in dynamic content, modals, and SPAs.
