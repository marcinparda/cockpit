import type { Config } from '@react-router/dev/config';

// Framework mode without a server: every page, post, newsletter and feed is rendered to a static
// file at build time (docs/adr/0010-parda-me-prerendered-react-router.md).
export default {
  appDirectory: 'app',
  buildDirectory:
    process.env['PARDA_ME_BUILD_DIR'] ?? '../../dist/apps/parda-me',
  ssr: false,
  // Imported lazily, by a relative path held in a variable: Nx reads this file natively for its
  // project graph, React Router loads it without the tsconfig path aliases, and a literal path
  // would make Nx count the lib as lazy-loaded by the app.
  async prerender({ getStaticPaths }) {
    const prerenderModule = '../../libs/parda-me/data-access/src/lib/prerender';
    const { prerenderPaths } = (await import(
      /* @vite-ignore */ prerenderModule
    )) as typeof import('../../libs/parda-me/data-access/src/lib/prerender');
    const { contentDir } = await import('./app/content-dir');
    return prerenderPaths(contentDir, getStaticPaths());
  },
} satisfies Config;
