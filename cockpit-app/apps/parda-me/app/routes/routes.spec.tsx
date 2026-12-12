import {
  createArticleMock,
  createEntrySummaryMock,
} from '@cockpit-app/parda-me-data-access/testing';
import type { Article } from '@cockpit-app/parda-me-data-access';
import { render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import * as contentServer from '../content.server';
import About, { loader as aboutLoader, meta as aboutMeta } from './about';
import Blog, { loader as blogLoader, meta as blogMeta } from './blog';
import { loader as blogFeedLoader } from './blogFeed';
import BlogPost, {
  clientLoader as blogPostClientLoader,
  loader as blogPostLoader,
  meta as blogPostMeta,
} from './blogPost';
import Home, { meta as homeMeta } from './home';
import { loader as newsFeedLoader } from './newsFeed';
import Newsletter, {
  loader as newsletterLoader,
  meta as newsletterMeta,
} from './newsletter';
import NewsletterEntry, {
  clientLoader as entryClientLoader,
  loader as entryLoader,
  meta as entryMeta,
} from './newsletterEntry';
import NotFound, { meta as notFoundMeta } from './notFound';
import Work, { meta as workMeta } from './work';

vi.mock('../content.server', async (importOriginal) => ({
  // The real feed paths; the content itself is faked.
  ...(await importOriginal<typeof import('../content.server')>()),
  entrySummaries: vi.fn(),
  loadArticle: vi.fn(),
  feedResponse: vi.fn(),
}));

const summary = (n: number) =>
  createEntrySummaryMock({ href: `/blog/p${n}/`, title: `Post ${n}` });

// Route components take React Router's generated props; the specs pass only what they read.
function renderRoute(Component: ComponentType<never>, props: object = {}) {
  const Route = Component as ComponentType<object>;
  render(<Route {...props} />);
}

const metaTitle = (meta: (args: never) => unknown, args: object = {}) =>
  (meta as (a: object) => { title?: string }[])(args)[0]?.title;

beforeEach(() => {
  vi.mocked(contentServer.entrySummaries).mockReturnValue(
    [1, 2, 3, 4].map(summary),
  );
  vi.mocked(contentServer.loadArticle).mockResolvedValue(
    createArticleMock({ title: 'DAL' }),
  );
});

describe('page routes', () => {
  it('shouldShowTheThreeNewestPostsOnAbout', () => {
    const data = aboutLoader();
    renderRoute(About, { loaderData: data });

    expect(data.recentPosts).toHaveLength(3);
    expect(screen.getByRole('link', { name: /Post 3/ })).toBeInTheDocument();
    expect(metaTitle(aboutMeta)).toBe('About me');
  });

  it('shouldListPostsAndNewslettersInTheirArchives', () => {
    renderRoute(Blog, { loaderData: blogLoader() });
    expect(screen.getByRole('link', { name: 'Blog RSS' })).toHaveAttribute(
      'href',
      '/blog.xml',
    );
    expect(metaTitle(blogMeta)).toBe('Blog');

    renderRoute(Newsletter, { loaderData: newsletterLoader() });
    expect(screen.getByRole('link', { name: 'News RSS' })).toHaveAttribute(
      'href',
      '/news.xml',
    );
    expect(contentServer.entrySummaries).toHaveBeenCalledWith('newsletters');
    expect(metaTitle(newsletterMeta)).toBe('News');
  });

  it('shouldRenderStaticPages', () => {
    renderRoute(Work);
    expect(
      screen.getByRole('heading', { name: 'What I do as a developer?' }),
    ).toBeInTheDocument();
    renderRoute(NotFound);
    expect(
      screen.getByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(metaTitle(workMeta)).toBe('Work');
    expect(metaTitle(notFoundMeta)).toBe('Page not found');
  });

  it('shouldSendTheHomePageOnToAbout', () => {
    const { container } = render(<Home />);

    expect(container).toBeEmptyDOMElement();
    expect((homeMeta as () => object[])()).toEqual([
      { httpEquiv: 'refresh', content: '0; url=/about' },
    ]);
  });
});

describe('article routes', () => {
  it.each([
    ['posts', BlogPost, blogPostLoader, blogPostClientLoader, blogPostMeta],
    ['newsletters', NewsletterEntry, entryLoader, entryClientLoader, entryMeta],
  ] as const)(
    'shouldLoadAndRenderOne%s',
    async (collection, Component, loader, clientLoader, meta) => {
      const data = await (loader as (a: object) => Promise<Article>)({
        params: { id: 'dal' },
      });
      renderRoute(Component, { loaderData: data });

      expect(contentServer.loadArticle).toHaveBeenCalledWith(collection, 'dal');
      expect(
        screen.getByRole('heading', { level: 1, name: 'DAL' }),
      ).toBeInTheDocument();
      expect(metaTitle(meta, { loaderData: data })).toBe('DAL');
      expect(metaTitle(meta, {})).toBe('Page not found');
      await expect(
        (clientLoader as (a: object) => Promise<unknown>)({
          serverLoader: async () => data,
        }),
      ).resolves.toBe(data);
    },
  );
});

describe('feed routes', () => {
  it('shouldServeEachCollectionsFeed', () => {
    const response = new Response('<rss/>');
    vi.mocked(contentServer.feedResponse).mockReturnValue(response);

    expect(blogFeedLoader()).toBe(response);
    expect(newsFeedLoader()).toBe(response);
    expect(contentServer.feedResponse).toHaveBeenNthCalledWith(1, 'posts');
    expect(contentServer.feedResponse).toHaveBeenNthCalledWith(
      2,
      'newsletters',
    );
  });
});
