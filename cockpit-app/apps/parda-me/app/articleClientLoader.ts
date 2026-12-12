import { data } from 'react-router';

/**
 * The article routes' `clientLoader`. An id the build didn't prerender reaches the browser through
 * nginx's 404 SPA fallback, and its `.data` file doesn't exist: answer it with a 404, which the root
 * ErrorBoundary shows as the 404 page. Prerendered pages hydrate from their own data and never
 * call it.
 */
export async function serverLoaderOr404<T>(
  serverLoader: () => Promise<T>,
): Promise<T> {
  try {
    return await serverLoader();
  } catch {
    throw data(null, { status: 404 });
  }
}
