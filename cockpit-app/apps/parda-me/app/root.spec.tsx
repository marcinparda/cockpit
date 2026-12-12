import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import App, { ErrorBoundary, HydrateFallback, Layout, meta } from './root';
import type { Route } from './+types/root';

function renderErrorBoundary(error: unknown) {
  render(
    <ErrorBoundary
      {...({ error, params: {} } as unknown as Route.ErrorBoundaryProps)}
    />,
  );
}

describe('HydrateFallback', () => {
  it('shouldBeTheNotFoundPageTitledPageNotFound', () => {
    render(<HydrateFallback />);

    expect(
      screen.getByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument();
    expect((meta as () => object[])()).toEqual([{ title: 'Page not found' }]);
  });
});

describe('ErrorBoundary', () => {
  it('shouldShowTheNotFoundPageForA404', () => {
    renderErrorBoundary({
      status: 404,
      statusText: 'Not Found',
      internal: false,
      data: null,
    });

    expect(
      screen.getByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument();
  });

  it('shouldShowAnErrorForAnythingElse', () => {
    renderErrorBoundary(new Error('boom'));

    expect(
      screen.getByRole('heading', { name: 'Something went wrong' }),
    ).toBeInTheDocument();
  });
});

describe('Layout', () => {
  it('shouldFrameTheRouteInTheSiteLayoutWithTheCurrentSectionMarked', async () => {
    const Stub = createRoutesStub([
      {
        path: '/blog',
        Component: () => (
          <Layout>
            <App />
          </Layout>
        ),
        children: [{ index: true, Component: () => <p>Archive</p> }],
      },
    ]);
    // Layout renders <html>; jsdom only warns about nesting it in a div.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(<Stub initialEntries={['/blog']} />);

    expect(await screen.findByText('Archive')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Blog' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
