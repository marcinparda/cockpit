import {
  collectionFeed,
  feedPath as collectionFeedPath,
  entrySummaries as collectionSummaries,
  loadArticle as findArticle,
  type Article,
  type Collection,
  type EntrySummary,
} from '@cockpit-app/parda-me-data-access';
import { data } from 'react-router';
import { contentDir } from './contentDir';

/** A collection's published entries, newest first, as the lists show them. */
export function entrySummaries(
  collection: Collection,
  dir = contentDir,
): EntrySummary[] {
  return collectionSummaries(dir, collection);
}

/** One published entry with its body rendered to HTML; a 404 response when there is none. */
export async function loadArticle(
  collection: Collection,
  id: string,
  dir = contentDir,
): Promise<Article> {
  const article = await findArticle(dir, collection, id);
  if (!article) {
    throw data(null, { status: 404 });
  }
  return article;
}

/** The RSS feed of a collection, as a `/blog.xml` or `/news.xml` response. */
export function feedResponse(
  collection: Collection,
  dir = contentDir,
): Response {
  return new Response(collectionFeed(dir, collection), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}

/** Where a collection's RSS feed is served, e.g. `/blog.xml`. */
export function feedPath(collection: Collection): string {
  return collectionFeedPath(collection);
}
