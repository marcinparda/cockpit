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
      intro={
        <>
          <p>
            This newsletter has ended. In the age of AI, specific knowledge is
            available instantly, and sites like Medium are bloated with
            generated articles, so I rarely read them anymore.
          </p>
          <p>
            What I read instead:{' '}
            <a href="https://www.przeprogramowani.pl/">Przeprogramowani</a>,{' '}
            <a href="https://newsletter.pragmaticengineer.com/">
              The Pragmatic Engineer
            </a>{' '}
            and <a href="https://www.olafsulich.pl/">Olaf Sulich&apos;s blog</a>
            .
          </p>
        </>
      }
      entries={loaderData.newsletters}
    />
  );
}
