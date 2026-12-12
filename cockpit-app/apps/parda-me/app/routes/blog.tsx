import { ArchivePage } from '@cockpit-app/parda-me-ui';
import { entrySummaries, feedPath } from '../content.server';
import type { Route } from './+types/blog';

export const meta: Route.MetaFunction = () => [{ title: 'Blog' }];

export function loader() {
  return { posts: entrySummaries('posts'), feedPath: feedPath('posts') };
}

export default function Blog({ loaderData }: Route.ComponentProps) {
  return (
    <ArchivePage
      heading="Blogposts"
      rss={{ href: loaderData.feedPath, label: 'Blog RSS' }}
      entries={loaderData.posts}
    />
  );
}
