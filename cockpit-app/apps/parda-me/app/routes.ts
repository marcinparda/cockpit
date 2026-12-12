import { index, route, type RouteConfig } from '@react-router/dev/routes';

// Every URL of the Astro site, unchanged.
export default [
  index('routes/home.tsx'),
  route('about', 'routes/about.tsx'),
  route('work', 'routes/work.tsx'),
  route('blog', 'routes/blog.tsx'),
  route('blog/:id', 'routes/blogPost.tsx'),
  route('newsletter', 'routes/newsletter.tsx'),
  route('newsletters/:id', 'routes/newsletterEntry.tsx'),
  route('blog.xml', 'routes/blogFeed.ts'),
  route('news.xml', 'routes/newsFeed.ts'),
  route('*', 'routes/notFound.tsx'),
] satisfies RouteConfig;
