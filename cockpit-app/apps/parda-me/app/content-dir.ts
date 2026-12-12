import { resolve } from 'node:path';

/**
 * The folder holding the `posts` and `newsletters` collections. Nx runs the build from this app's
 * folder; the journey tests point `PARDA_ME_CONTENT_DIR` at their fixture content instead.
 */
export const contentDir = resolve(
  process.env['PARDA_ME_CONTENT_DIR'] ?? 'content',
);
