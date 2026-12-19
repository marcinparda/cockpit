import '@fontsource-variable/comfortaa';
import '@fontsource-variable/raleway';
import {
  NotFoundPage,
  SiteLayout,
  THEME_INIT_SCRIPT,
} from '@cockpit-app/parda-me-ui';
import type { ReactNode } from 'react';
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from 'react-router';
import type { Route } from './+types/root';
import './styles.css';

export interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { pathname } = useLocation();
  return (
    // `data-theme` is set by the inline script before hydration, hence the suppressed warning.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <meta name="viewport" content="width=device-width" />
        <meta name="color-scheme" content="light dark" />
        {/* eslint-disable-next-line react/no-danger -- constant theme bootstrap script, no user input */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body className="prose inline overflow-y-scroll bg-slate-50 dark:bg-slate-900">
        <SiteLayout pathname={pathname}>{children}</SiteLayout>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/**
 * The page nginx serves for every unknown path (`__spa-fallback.html`, with a 404 status) shows
 * before the app hydrates, so it is the 404 page: readable without JavaScript.
 */
export function HydrateFallback() {
  return <NotFoundPage />;
}

/** The fallback page's title; every route sets its own. */
export const meta: Route.MetaFunction = () => [{ title: 'Page not found' }];

export default function App() {
  return <Outlet />;
}

/** A missing post or newsletter (its loader's 404) shows the 404 page; anything else, an error. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }
  return (
    <>
      <h1>Something went wrong</h1>
      <a href="/about">Go to the home page</a>
    </>
  );
}
