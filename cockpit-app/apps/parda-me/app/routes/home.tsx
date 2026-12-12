import type { Route } from './+types/home';

// `/` has no page of its own. nginx answers it with a redirect to `/about`; this prerendered page
// does the same where nginx doesn't (the dev server), as the Astro site did. A loader redirect
// would break the SPA fallback the build renders from this path.
export const meta: Route.MetaFunction = () => [
  { httpEquiv: 'refresh', content: '0; url=/about' },
];

export default function Home() {
  return null;
}
