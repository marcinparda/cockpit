import {
  COLLECTIONS,
  entryPath,
  SITE_ORIGIN,
  type Collection,
} from './collections';
import type { ContentEntry } from './content';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** One `<item>`; throws when the entry has no id, so a feed never links to a missing page. */
function renderItem(collection: Collection, entry: ContentEntry): string {
  if (!entry.id) {
    throw new Error(
      `Feed item "${entry.title}" has no id, so it has no page to link to`,
    );
  }
  const link = escapeXml(SITE_ORIGIN + entryPath(collection, entry.id));
  const description = entry.description
    ? `<description>${escapeXml(entry.description)}</description>`
    : '';
  return (
    `<item><title>${escapeXml(entry.title)}</title>` +
    `<link>${link}</link><guid isPermaLink="true">${link}</guid>` +
    description +
    `<pubDate>${entry.pubDate.toUTCString()}</pubDate></item>`
  );
}

/** A collection's RSS 2.0 feed of the given entries, each item linking to its page by content id. */
export function renderFeed(
  collection: Collection,
  entries: ContentEntry[],
): string {
  const { title, description } = COLLECTIONS[collection].feed;
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0"><channel>' +
    `<title>${escapeXml(title)}</title>` +
    `<description>${escapeXml(description)}</description>` +
    `<link>${SITE_ORIGIN}/</link>` +
    '<language>en-us</language>' +
    entries.map((entry) => renderItem(collection, entry)).join('') +
    '</channel></rss>'
  );
}
