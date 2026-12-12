import { COLLECTION_NAMES, COLLECTIONS, entryPath } from './collections';
import { loadCollection } from './content';

/**
 * The paths `react-router.config.ts` prerenders: the router's static paths, every collection's
 * feed, and a page per published entry, each once. React Router matches entry paths without the
 * trailing slash and writes each page as `<path>/index.html`, so the `/blog/<id>/` links resolve.
 */
export function prerenderPaths(
  contentDir: string,
  staticPaths: string[],
): string[] {
  const feedPaths = COLLECTION_NAMES.map(
    (collection) => COLLECTIONS[collection].feed.path,
  );
  const entryPaths = COLLECTION_NAMES.flatMap((collection) =>
    loadCollection(contentDir, collection).map((entry) =>
      entryPath(collection, entry.id).replace(/\/$/, ''),
    ),
  );
  return [...new Set([...staticPaths, ...feedPaths, ...entryPaths])];
}
