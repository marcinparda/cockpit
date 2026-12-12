import { WorkPage } from '@cockpit-app/parda-me-ui';
import type { Route } from './+types/work';

export const meta: Route.MetaFunction = () => [{ title: 'Work' }];

export default function Work() {
  return <WorkPage />;
}
