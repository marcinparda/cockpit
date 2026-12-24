import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HomePage } from './HomePage';

const { helpers } = vi.hoisted(() => ({
  helpers: [] as { to: string; title: string; description: string }[],
}));
vi.mock('./helpers', () => ({ helpers }));

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  it('always offers Settings', () => {
    helpers.length = 0;

    renderHome();

    expect(screen.getByRole('link', { name: /Settings/ })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('shows a card for each listed helper before Settings', () => {
    helpers.splice(
      0,
      helpers.length,
      { to: '/dice', title: 'Dice', description: 'Fair dice' },
      { to: '/spy', title: 'Spy', description: 'Find the spy' },
    );

    renderHome();

    expect(
      screen.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual(['/dice', '/spy', '/settings']);
  });
});
