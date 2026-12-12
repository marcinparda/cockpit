## Development Conventions

### Predictable Structure
Organize files and directories in a logical, navigable layout.

### Up-to-Date Documentation
Keep README files current with setup steps, architecture overview, and contribution guidelines.

### Clean Version Control
Write clear commit messages, use feature branches, and add meaningful descriptions to pull requests.

### Environment Variables
Store configuration in environment variables; never commit secrets or API keys.

### Minimal Dependencies
Keep dependencies lean and up-to-date; document why major ones are included. `cockpit-app/package.json` pins exact versions, and build-only packages (Tailwind, Vite plugins) live in `devDependencies`. Its `overrides` block pins patched transitives (`tar`, `glob`, `minimatch`) that no direct bump reaches, so `npm audit` stays at 0; drop an override once its parent ships the fix. Install with plain `npm ci`, never `--legacy-peer-deps`. Write `cockpit-app/package-lock.json` with the npm major the CI runners use (Node 20's npm 10, e.g. `npx npm@10 install`): npm 11 leaves out the nested dependencies of optional platform packages (the `wasm32-wasi` bindings), and CI's `npm ci` then fails with "Missing: … from lock file".

### Consistent Reviews
Follow a defined code review process with clear expectations for reviewers and authors.

### Testing Standards
Define required test coverage (unit, integration, etc.) before merging.

### Feature Flags
Use flags for incomplete features instead of long-lived branches.

### Changelog Updates
Maintain a changelog or release notes for significant changes.

### Build What's Needed
Avoid speculative code and "just in case" additions (see minimal-implementation.md).
