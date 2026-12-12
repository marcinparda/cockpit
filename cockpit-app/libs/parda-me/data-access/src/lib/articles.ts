import { entryPath, type Collection } from './collections';
import { findEntry, loadCollection } from './content';
import { renderMarkdown } from './markdown';
import { renderFeed } from './rss';

/** What a list of entries shows for one: its page, title and date. */
export interface EntrySummary {
  href: string;
  title: string;
  pubDate: Date;
}

/** One entry ready to show: its body rendered to HTML. */
export interface Article {
  title: string;
  pubDate: Date;
  html: string;
}

/** A collection's published entries, newest first, as the archive and recent-posts lists show them. */
export function entrySummaries(
  contentDir: string,
  collection: Collection,
): EntrySummary[] {
  return loadCollection(contentDir, collection).map(
    ({ id, title, pubDate }) => ({
      href: entryPath(collection, id),
      title,
      pubDate,
    }),
  );
}

/**
 * A published entry with its Markdown rendered; `undefined` when there is none (unknown id or a
 * draft). Relative images resolve under `/content/<collection>/`, where the build copies them.
 */
export async function loadArticle(
  contentDir: string,
  collection: Collection,
  id: string,
): Promise<Article | undefined> {
  const entry = findEntry(contentDir, collection, id);
  if (!entry) return undefined;
  const html = await renderMarkdown(entry.body, {
    imagesBaseUrl: `/content/${collection}/`,
  });
  return { title: entry.title, pubDate: entry.pubDate, html };
}

/** A collection's RSS feed of its published entries. */
export function collectionFeed(
  contentDir: string,
  collection: Collection,
): string {
  return renderFeed(collection, loadCollection(contentDir, collection));
}
