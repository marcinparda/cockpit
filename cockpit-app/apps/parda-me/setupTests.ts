import '@testing-library/jest-dom/vitest';

// React Router's ScrollRestoration scrolls on render; jsdom doesn't implement it. (The Node
// environment specs have no window at all.)
if (typeof window !== 'undefined') {
  window.scrollTo = () => undefined;
}
