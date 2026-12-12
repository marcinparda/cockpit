import { NotFoundPage } from '@cockpit-app/parda-me-ui';
import type { Route } from './+types/notFound';

export const meta: Route.MetaFunction = () => [{ title: 'Page not found' }];

export default function NotFound() {
  return <NotFoundPage />;
}
