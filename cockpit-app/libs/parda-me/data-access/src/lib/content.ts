import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { z } from 'zod';
import type { Collection } from './collections';

// The frontmatter schemas the Astro site validated with (its `src/content/config.ts`), plus the
// optional post `description` the RSS feed reads.
const postSchema = z.object({
  title: z.string(),
  pubDate: z.date(),
  description: z.string().optional(),
  tags: z.array(z.string()),
  draft: z.boolean().optional(),
});

const newsletterSchema = z.object({
  title: z.string(),
  pubDate: z.date(),
  tags: z.array(z.string()),
});

const schemas: Record<Collection, typeof postSchema | typeof newsletterSchema> =
  {
    posts: postSchema,
    newsletters: newsletterSchema,
  };

export interface ContentEntry {
  id: string;
  title: string;
  pubDate: Date;
  description?: string;
  tags: string[];
  body: string;
}

function readEntry(
  dir: string,
  file: string,
  collection: Collection,
): ContentEntry & { draft?: boolean } {
  const { data, content } = matter(readFileSync(path.join(dir, file), 'utf8'));
  const parsed = schemas[collection].safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `Invalid frontmatter in ${collection}/${file}: ${z.prettifyError(parsed.error)}`,
    );
  }
  return { id: file.replace(/\.md$/, ''), ...parsed.data, body: content };
}

/**
 * Reads every Markdown file of a collection, validates its frontmatter (throwing on the first
 * invalid file, which fails the build) and returns the published entries, newest first.
 */
export function loadCollection(
  contentDir: string,
  collection: Collection,
): ContentEntry[] {
  const dir = path.join(contentDir, collection);
  return readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .map((file) => readEntry(dir, file, collection))
    .filter(({ draft }) => draft !== true)
    .map(({ draft: _draft, ...entry }) => entry)
    .sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());
}

export function findEntry(
  contentDir: string,
  collection: Collection,
  id: string,
): ContentEntry | undefined {
  return loadCollection(contentDir, collection).find(
    (entry) => entry.id === id,
  );
}
