import { AboutPage } from '@cockpit-app/parda-me-ui';
import { entrySummaries } from '../content.server';
import type { Route } from './+types/about';

export const meta: Route.MetaFunction = () => [{ title: 'About me' }];

export function loader() {
  return { recentPosts: entrySummaries('posts').slice(0, 3) };
}

export default function About({ loaderData }: Route.ComponentProps) {
  return <AboutPage recentPosts={loaderData.recentPosts} />;
}
