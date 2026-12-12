import { index, route, type RouteConfig } from '@react-router/dev/routes';

// Every URL of the Astro site, unchanged.
export default [
  index('routes/home.tsx'),
  route('about', 'routes/about.tsx'),
  route('work', 'routes/work.tsx'),
  route('blog', 'routes/blog.tsx'),
  route('blog/:id', 'routes/blog-post.tsx'),
  route('newsletter', 'routes/newsletter.tsx'),
  route('newsletters/:id', 'routes/newsletter-entry.tsx'),
  route('blog.xml', 'routes/blog-feed.ts'),
  route('news.xml', 'routes/news-feed.ts'),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig;
