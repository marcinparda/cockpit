## Validation

### Server-Side Always
Enforced by: audit

Validate on the server; client-side validation alone is insufficient for security and data integrity.

### Client-Side for Feedback
Enforced by: review

Use client-side validation for immediate user feedback, but duplicate checks server-side.

### Validate Early
Enforced by: review

Check inputs as early as possible and reject invalid data before processing.

### Specific Errors
Enforced by: review

Provide clear, field-specific messages that help users correct their input.

### Allowlists Over Blocklists
Enforced by: review

Define what's allowed rather than trying to block everything else.

### Type and Format Checks
Enforced by: review

Validate data types, formats, ranges, and required fields systematically.

### Input Sanitization
Enforced by: lint (ruff S608, S602)

Sanitize user input to prevent injection attacks (SQL, XSS, command injection).

### Business Rules
Enforced by: audit

Validate business logic (sufficient balance, valid dates) at the appropriate layer.

### Consistent Enforcement
Enforced by: audit

Apply validation uniformly across all entry points (forms, APIs, background jobs).
