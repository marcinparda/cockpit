## Error Handling

### Clear User Messages
Enforced by: review

Show helpful, actionable messages without exposing internal details or security-sensitive information.

### Fail Fast
Enforced by: review

Validate inputs and check preconditions early; reject invalid data before it causes deeper issues.

### Catch Specific Exception Types
Enforced by: lint (ruff BLE)

Catch specific exception types instead of generic ones (`except ValueError`, not `except Exception`) to enable precise error handling. This is about catching, not defining: the backend defines no custom exception subclasses ([api.md](../backend/api.md#httpexception-in-service-layer)).

### Centralized Handling
Enforced by: audit

Catch and process errors at appropriate boundaries (controllers, API layers) rather than scattering try-catch throughout.

### Graceful Degradation
Enforced by: audit

When non-critical services fail, continue operating with reduced functionality rather than crashing entirely.

### Retry with Backoff
Enforced by: review

Use exponential backoff for transient failures when calling external services.

### Resource Cleanup
Enforced by: lint (ruff SIM115)

Always release resources (file handles, connections) in finally blocks or equivalent cleanup mechanisms.
