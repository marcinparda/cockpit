import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HomePage } from './HomePage';

const { helpers } = vi.hoisted(() => ({
  helpers: [] as {
    to: string;
    title: string;
    art: null;
    x: number;
    y: number;
  }[],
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

  it('shows each listed helper as an object before Settings', () => {
    helpers.splice(
      0,
      helpers.length,
      { to: '/dice', title: 'Dice', art: null, x: 70, y: 30 },
      { to: '/spy', title: 'Spy', art: null, x: 30, y: 60 },
    );

    renderHome();

    expect(
      screen.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual(['/dice', '/spy', '/settings']);
  });
});
