# parda-me

The public App at `parda.me`: about page, work history, blog and newsletter archive, with RSS feeds. Part of the `cockpit-app` Nx monorepo (`apps/parda-me/`). Moved here from the Astro repo `marcinparda/parda.me` (#321) with the same content, look and URLs.

- **Port**: 4200 (dev server and prod container `parda-me`, image `ghcr.io/marcinparda/cockpit-parda-me:latest`, `parda.me`)
- **Framework**: React Router 7 in framework mode with `ssr: false` and `prerender`, Vite, React 19, Tailwind CSS v4 with `@tailwindcss/typography`. Every page is a static file written at build time ([ADR 0010](../../adr/0010-parda-me-prerendered-react-router.md)). No API calls, no login.
- **Deployment**: independent Docker container (pinned `nginx` Alpine), `linux/arm64`, rebuilt on `nx affected` when changed. Not an SPA: nginx serves the prerendered files and answers unknown paths with a real 404.
- **Cutover from Vercel**: [`cutover.md`](cutover.md) (human steps).

## URLs

Unchanged from the Astro site: `/` (301 to `/about`), `/about`, `/work`, `/blog`, `/blog/<id>/`, `/newsletter`, `/newsletters/<id>/`, `/blog.xml`, `/news.xml`, plus the `public/` files (`/cv.pdf`, which the CV App sends anonymous visitors to, `/face.png`, ...). Each page answers with and without the trailing slash. `<id>` is the Markdown file name.

The newsletter has ended (#118): `/newsletter` opens with a note saying so and linking the newsletters the owner reads now (`ArchivePage`'s optional `intro`); archived entries, their pages and `/news.xml` stay.

## Content

- `apps/parda-me/content/posts/` and `content/newsletters/`: one Markdown file per entry, frontmatter validated by zod (`parda-me-data-access`, `content.ts`): posts `{ title, pubDate, description?, tags, draft? }`, newsletters `{ title, pubDate, tags }`. Invalid frontmatter fails the build, naming the file. Drafts (`draft: true`) appear nowhere: no page, no list, no feed.
- Images sit next to the posts (`content/posts/images/`) and are referenced relatively (`./images/a.png`). The pipeline points them at `/content/posts/images/a.png`, and the `contentAssets.ts` Vite plugin serves that path in dev and copies the files into the build.
- `content/linkedin/` and `content/wip/` (post templates) are stored but not routed.
- Prettier skips `content/` (`.prettierignore`): posts are published as written, code blocks included.
- `PARDA_ME_CONTENT_DIR` points the build at another content folder (the journey tests use `apps/parda-me-e2e/fixtures/content`), `PARDA_ME_BUILD_DIR` at another output folder.

## Markdown

`renderMarkdown` (`parda-me-data-access`) reproduces Astro's pipeline: GFM, smart quotes, raw HTML, GitHub-style heading ids, Shiki `github-dark` highlighting (plain text for unlabelled blocks), and Mermaid diagrams rendered to SVG images at build time by `rehype-mermaid` (`img-svg` strategy, with a dark variant). Mermaid runs in a headless Chromium through Playwright: [CI/CD](../../deployment/CICD.md) says where it is installed.

## Code layout

- `apps/parda-me`: React Router config (`react-router.config.ts`, prerender list), `app/routes.ts`, route modules (loaders compose the data-access functions, components render `parda-me-ui` pages), `app/root.tsx` (document, `SiteLayout`, 404 fallback, ErrorBoundary), `app/content.server.ts` (binds the content dir; turns a missing article into a 404 and a feed into an RSS response; hands route modules the feed path, since they can't import the Node-only data-access barrel), nginx config and Dockerfile.
- `libs/parda-me/data-access` (`scope:parda-me`, `type:data-access`, build-time Node code): `collections.ts` (each collection's page path and feed: the one place a URL is derived from), `entrySummaries` / `loadArticle` / `collectionFeed` on top of `loadCollection`, `renderMarkdown` and `renderFeed` (RSS 2.0, item links `https://parda.me/<path>/<id>/`), and `prerenderPaths`. Mock factories live in the test-only entry point `@cockpit-app/parda-me-data-access/testing`.
- `libs/parda-me/ui` (`scope:parda-me`, `type:ui`, pure): `SiteLayout` (title with the light/dark toggle, nav, footer), `AboutPage`, `WorkPage`, `ArchivePage` (entries by year), `ArticlePage`, `NotFoundPage`, and the static data (projects, recommendations, certificates). Links are plain `<a>`, so every navigation loads a prerendered page. Dates format in UTC so the prerendered HTML matches what the browser hydrates.

## 404s

nginx answers an unknown path with status 404 and React Router's `__spa-fallback.html`. That file is rendered from the root's `HydrateFallback`, so it already is the 404 page (title included) without JavaScript; it then hydrates into `NotFoundPage` (the `*` route). For `/blog/<unknown>/` and `/newsletters/<unknown>/` the client finds no prerendered `.data` file; the article routes' `clientLoader` turns that into a 404 response, which the root ErrorBoundary renders as the same page.

## Tests

- Unit: `nx test parda-me-data-access` (content, Markdown with Shiki and Mermaid, RSS, prerender paths), `nx test parda-me-ui`, `nx test parda-me`.
- Journeys: `make app-e2e APP=parda-me` (`parda-me-e2e`, `e2e` tier only, no API stack); how `serve.sh` serves them: [Running Journey Tests](../../standards/testing/test-writing.md#running-journey-tests).
