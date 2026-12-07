## Frontend Formatting Standards

Prettier formats everything in `cockpit-app` except `.prettierignore` (build output and the generated API types); the [quality gate](../global/quality-gate.md) enforces it.

### Single Quotes for Strings
TypeScript and JavaScript files use single quotes. Source: `.prettierrc` singleQuote: true, `.editorconfig` ij_typescript_use_double_quotes = false.

```ts
const name = 'hello'; // correct
const name = "hello"; // wrong
```

### Tailwind CSS Class Sorting
Tailwind classes auto-sorted by `prettier-plugin-tailwindcss`. Never manually order classes. Source: `.prettierrc` plugins.
