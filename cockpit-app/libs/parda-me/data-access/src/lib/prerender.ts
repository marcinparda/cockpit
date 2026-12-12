import { loadCollection } from './content';

/** Every post's page lives at `/blog/<id>/`, every newsletter's at `/newsletters/<id>/`. */
export const collectionPaths = {
  posts: '/blog',
  newsletters: '/newsletters',
} as const;

/**
 * The paths `react-router.config.ts` prerenders: the router's static paths, both RSS feeds, and a
 * page per published post and newsletter, each once. React Router matches them without a trailing
 * slash and writes each page as `<path>/index.html`, so the site's `/blog/<id>/` links resolve.
 */
export function prerenderPaths(
  contentDir: string,
  staticPaths: string[],
): string[] {
  const entryPaths = (['posts', 'newsletters'] as const).flatMap((collection) =>
    loadCollection(contentDir, collection).map(
      (entry) => `${collectionPaths[collection]}/${entry.id}`,
    ),
  );
  return [
    ...new Set([...staticPaths, '/blog.xml', '/news.xml', ...entryPaths]),
  ];
}
