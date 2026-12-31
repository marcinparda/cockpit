## Development Conventions

### Predictable Structure
Enforced by: review

Organize files and directories in a logical, navigable layout.

### Up-to-Date Documentation
Enforced by: review

Keep README files current with setup steps, architecture overview, and contribution guidelines.

### Clean Version Control
Enforced by: review

Write clear commit messages, use feature branches, and add meaningful descriptions to pull requests.

### Environment Variables
Enforced by: review

Store configuration in environment variables.

### Never Commit Secrets
Enforced by: script (scripts/standards-checks/secrets.sh)

Never commit secrets or API keys. gitleaks scans the working tree with its default rules.

### Minimal Dependencies
Enforced by: script (dependencies)

Keep dependencies lean and up-to-date; document why major ones are included. `cockpit-app/package.json` pins exact versions, and build-only packages (Tailwind, Vite plugins) live in `devDependencies`. Its `overrides` block pins patched transitives (`tar`, `glob`, `minimatch`, `@isaacs/nonrecursive-glob-match`, `semver`, `dompurify`, `katex`, `postcss-selector-parser`) that no direct bump reaches, so `npm audit` stays at 0 (`scripts/standards-checks/dependencies.py` fails on any advisory, on a version that is not exact and on `--legacy-peer-deps`); drop an override once its parent ships the fix. `parse5` under `jsdom` is pinned too, only until `jsdom` 22 is bumped to a major that uses parse5 8; parse5 8 is ESM-only, so tests need Node 20.19 or newer. Install with plain `npm ci`, never `--legacy-peer-deps`. Write `cockpit-app/package-lock.json` with the npm major the CI runners use (Node 20's npm 10, e.g. `npx npm@10 install`): npm 11 leaves out the nested dependencies of optional platform packages (the `wasm32-wasi` bindings), and CI's `npm ci` then fails with "Missing: … from lock file".

### Consistent Reviews
Enforced by: review

Follow a defined code review process with clear expectations for reviewers and authors.

### Testing Standards
Enforced by: review

Define required test coverage (unit, integration, etc.) before merging.

### Feature Flags
Enforced by: review

Use flags for incomplete features instead of long-lived branches.

### Changelog Updates
Enforced by: review

Maintain a changelog or release notes for significant changes.

### Build What's Needed
Enforced by: review

Avoid speculative code and "just in case" additions (see minimal-implementation.md).
