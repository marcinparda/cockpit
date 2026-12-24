import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AppLayout from './AppLayout';

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  logoutAndRedirect: vi.fn(),
}));

describe('AppLayout', () => {
  it('frames the page with the Year Goals shell, its nav and the User menu', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<AppLayout user={{ email: 'me@example.com' }} />}>
            <Route path="*" element={<p>Page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Year Goals')).toBeInTheDocument();
    expect(screen.getByText('me@example.com')).toBeInTheDocument();
    expect(screen.getByText('Page')).toBeInTheDocument();
    for (const [name, href] of [
      ['Year', '/'],
      ['Month', '/month'],
      ['Plan the year', '/plan'],
    ]) {
      expect(screen.getAllByRole('link', { name })[0]).toHaveAttribute(
        'href',
        href,
      );
    }
  });
});
