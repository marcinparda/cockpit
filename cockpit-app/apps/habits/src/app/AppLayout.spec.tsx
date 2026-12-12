import { lazy } from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  logoutAndRedirect: vi.fn(),
}));

import AppLayout from './AppLayout';
import { navItems } from './navItems';

function renderLayout(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout user={{ email: 'me@example.com' }} />}>
          <Route path="*" element={<p>Page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppLayout', () => {
  it('shows a loading fallback while a lazy page loads, then the page', async () => {
    const LazyPage = lazy(() =>
      Promise.resolve({ default: () => <p>Lazy page</p> }),
    );
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<AppLayout user={{ email: 'me@example.com' }} />}>
            <Route path="*" element={<LazyPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByText('Lazy page')).toBeInTheDocument();
  });

  it('renders the shared shell with user email and page', () => {
    renderLayout();
    expect(screen.getByText('me@example.com')).toBeInTheDocument();
    expect(screen.getByText('Page')).toBeInTheDocument();
  });

  it('shows every nav item in header and bottom nav', () => {
    renderLayout();
    for (const nav of screen.getAllByRole('navigation')) {
      const hrefs = within(nav)
        .getAllByRole('link')
        .map((l) => l.getAttribute('href'));
      expect(hrefs).toEqual(navItems.map((i) => i.to));
    }
  });
});
