import '@fontsource-variable/comfortaa';
import '@fontsource-variable/raleway';
import { NotFoundPage, SiteLayout } from '@cockpit-app/parda-me-ui';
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

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <meta name="viewport" content="width=device-width" />
        <Meta />
        <Links />
      </head>
      <body className="prose inline overflow-y-scroll bg-slate-50">
        <SiteLayout pathname={pathname}>{children}</SiteLayout>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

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
