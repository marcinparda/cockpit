# parda.me is a prerendered React Router app

Enforced by: script (parda-me-prerender)

`parda-me` is the first App that is public, has no API and must keep static, crawlable URLs. Every other App is a client-rendered SPA served with an `index.html` fallback. parda.me uses React Router 7 in framework mode with `ssr: false` and `prerender` instead: the build runs each route's loader in Node and writes every page, post, newsletter and RSS feed as a static file. nginx serves those files and returns a real 404 for anything else.

## Considered options

- **Client-rendered SPA, like the other Apps**: rejected. Posts would be empty HTML until JavaScript runs (bad for search and RSS readers), Mermaid would have to render in the browser, and unknown paths would answer 200.
- **Keep Astro, moved into the monorepo**: rejected. It is a second framework with its own conventions, outside the React libs and the Nx React tooling every other App uses.
- **React Router with a Node server (`ssr: true`)**: rejected. It would run a Node process on the Pi for content that only changes on deploy.

## Consequences

- Loaders run only at build time. Content changes need a rebuild and a deploy, and route code that runs in loaders is Node code (`fs`, Playwright for Mermaid).
- Mermaid renders in a headless Chromium during the build, so CI installs Chromium for jobs that build or test parda-me.
- nginx config differs from the other Apps: no `try_files ... /index.html`; a 404 serves React Router's `__spa-fallback.html` with status 404.
- `react-router.config.ts` is read natively by Nx for its project graph and by React Router without tsconfig path aliases, so it imports the prerender helper lazily by a relative path.
