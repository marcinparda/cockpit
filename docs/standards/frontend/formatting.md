## Frontend Formatting Standards

Prettier formats everything in `cockpit-app` except `.prettierignore` (build output and the generated API types); the [quality gate](../global/quality-gate.md) enforces it.

### Single Quotes for Strings
Enforced by: lint (Prettier singleQuote)

TypeScript and JavaScript files use single quotes. Source: `cockpit-app/.prettierrc` singleQuote: true, `cockpit-app/.editorconfig` ij_typescript_use_double_quotes = false.

```ts
const name = 'hello'; // correct
const name = "hello"; // wrong
```

### Tailwind CSS Class Sorting
Enforced by: lint (prettier-plugin-tailwindcss)

Tailwind classes auto-sorted by `prettier-plugin-tailwindcss`. Never manually order classes. Source: `cockpit-app/.prettierrc` plugins.
