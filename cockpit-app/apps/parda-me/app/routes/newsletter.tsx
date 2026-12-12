import { ArchivePage } from '@cockpit-app/parda-me-ui';
import { entrySummaries, feedPath } from '../content.server';
import type { Route } from './+types/newsletter';

export const meta: Route.MetaFunction = () => [{ title: 'News' }];

export function loader() {
  return {
    newsletters: entrySummaries('newsletters'),
    feedPath: feedPath('newsletters'),
  };
}

export default function Newsletter({ loaderData }: Route.ComponentProps) {
  return (
    <ArchivePage
      heading="News"
      rss={{ href: loaderData.feedPath, label: 'News RSS' }}
      entries={loaderData.newsletters}
    />
  );
}
