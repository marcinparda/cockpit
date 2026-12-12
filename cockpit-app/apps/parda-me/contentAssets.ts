import {
  createReadStream,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const COLLECTIONS = ['posts', 'newsletters'];
const URL_BASE = '/content/';

function assetFiles(contentDir: string): string[] {
  return COLLECTIONS.flatMap((collection) => {
    const dir = path.join(contentDir, collection);
    return readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .map((file) => path.join(collection, file))
      .filter(
        (file) =>
          !file.endsWith('.md') &&
          statSync(path.join(contentDir, file)).isFile(),
      );
  });
}

/**
 * Serves the images that sit next to the posts and newsletters at `/content/<collection>/...`
 * (where Markdown's relative image paths point) and copies them into the client build.
 */
export function contentAssets(contentDir: string): Plugin {
  return {
    name: 'parda-me-content-assets',
    configureServer(server) {
      server.middlewares.use(URL_BASE, (req, res, next) => {
        const relative = decodeURIComponent(
          (req.url ?? '').split('?')[0],
        ).replace(/^\/+/, '');
        const file = path.join(contentDir, relative);
        const inCollection = COLLECTIONS.some((c) =>
          file.startsWith(path.join(contentDir, c) + path.sep),
        );
        if (
          !inCollection ||
          file.endsWith('.md') ||
          !existsSync(file) ||
          !statSync(file).isFile()
        ) {
          next();
          return;
        }
        createReadStream(file).pipe(res);
      });
    },
    generateBundle() {
      if (this.environment.name !== 'client') return;
      for (const file of assetFiles(contentDir)) {
        this.emitFile({
          type: 'asset',
          fileName: `content/${file.split(path.sep).join('/')}`,
          source: readFileSync(path.join(contentDir, file)),
        });
      }
    },
  };
}
