import type { ContentEntry } from './content';

export interface FeedChannel {
  title: string;
  description: string;
  /** Site origin, e.g. `https://parda.me`. */
  site: string;
  /** Path the items' pages live under, e.g. `/blog`: an item links to `<site><path>/<id>/`. */
  path: string;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderItem(channel: FeedChannel, entry: ContentEntry): string {
  if (!entry.id) {
    throw new Error(
      `Feed item "${entry.title}" has no id, so it has no page to link to`,
    );
  }
  const link = escapeXml(`${channel.site}${channel.path}/${entry.id}/`);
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

/** An RSS 2.0 feed of published entries, each item linking to its page by content id. */
export function renderFeed(
  channel: FeedChannel,
  entries: ContentEntry[],
): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0"><channel>' +
    `<title>${escapeXml(channel.title)}</title>` +
    `<description>${escapeXml(channel.description)}</description>` +
    `<link>${escapeXml(channel.site)}/</link>` +
    '<language>en-us</language>' +
    entries.map((entry) => renderItem(channel, entry)).join('') +
    '</channel></rss>'
  );
}
