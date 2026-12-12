/** The site's public origin: feed links are absolute. */
export const SITE_ORIGIN = 'https://parda.me';

/**
 * What each content collection is on the site: where its entries' pages live and its RSS feed.
 * Everything that builds a URL for an entry or a feed derives it from here.
 */
export const COLLECTIONS = {
  posts: {
    path: '/blog',
    feed: {
      path: '/blog.xml',
      title: 'parda.me | Blog',
      description: 'Typescript tech blog & newsletter',
    },
  },
  newsletters: {
    path: '/newsletters',
    feed: {
      path: '/news.xml',
      title: 'parda.me | News',
      description: 'Typescript related news',
    },
  },
} as const;

export type Collection = keyof typeof COLLECTIONS;

export const COLLECTION_NAMES = Object.keys(COLLECTIONS) as Collection[];

/** Where a collection's RSS feed is served, e.g. `/blog.xml`. */
export function feedPath(collection: Collection): string {
  return COLLECTIONS[collection].feed.path;
}

/** An entry's page, `/blog/<id>/`, with the trailing slash the site's links have always used. */
export function entryPath(collection: Collection, id: string): string {
  return `${COLLECTIONS[collection].path}/${id}/`;
}
