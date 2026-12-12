import { ArticlePage } from '@cockpit-app/parda-me-ui';
import { serverLoaderOr404 } from '../article-client-loader';
import { loadArticle } from '../content.server';
import type { Route } from './+types/newsletter-entry';

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.title ?? 'Page not found' },
];

export function loader({ params }: Route.LoaderArgs) {
  return loadArticle('newsletters', params.id);
}

export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
  return serverLoaderOr404(serverLoader);
}

export default function NewsletterEntry({ loaderData }: Route.ComponentProps) {
  return <ArticlePage {...loaderData} />;
}
