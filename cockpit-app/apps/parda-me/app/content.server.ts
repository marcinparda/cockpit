import {
  collectionPaths,
  findEntry,
  loadCollection,
  renderFeed,
  renderMarkdown,
  type Collection,
} from '@cockpit-app/parda-me-data-access';
import type { EntrySummary } from '@cockpit-app/parda-me-ui';
import { data } from 'react-router';
import { contentDir } from './content-dir';

export const SITE = 'https://parda.me';

/** A collection's published entries, newest first, as the lists show them. */
export function entrySummaries(
  collection: Collection,
  dir = contentDir,
): EntrySummary[] {
  return loadCollection(dir, collection).map(({ id, title, pubDate }) => ({
    href: `${collectionPaths[collection]}/${id}/`,
    title,
    pubDate,
  }));
}

/** One published entry with its body rendered to HTML; a 404 response when there is none. */
export async function loadArticle(
  collection: Collection,
  id: string,
  dir = contentDir,
) {
  const entry = findEntry(dir, collection, id);
  if (!entry) {
    throw data(null, { status: 404 });
  }
  const html = await renderMarkdown(entry.body, {
    imagesBaseUrl: `/content/${collection}/`,
  });
  return { title: entry.title, pubDate: entry.pubDate, html };
}

const FEEDS = {
  posts: {
    title: 'parda.me | Blog',
    description: 'Typescript tech blog & newsletter',
  },
  newsletters: {
    title: 'parda.me | News',
    description: 'Typescript related news',
  },
};

/** The RSS feed of a collection, as a `/blog.xml` or `/news.xml` response. */
export function feedResponse(
  collection: Collection,
  dir = contentDir,
): Response {
  const xml = renderFeed(
    { ...FEEDS[collection], site: SITE, path: collectionPaths[collection] },
    loadCollection(dir, collection),
  );
  return new Response(xml, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}
