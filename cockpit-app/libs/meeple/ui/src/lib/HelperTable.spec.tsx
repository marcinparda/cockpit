import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { HelperTable } from './HelperTable';

const helpers = [
  { to: '/dice', title: 'Dice', art: <svg />, x: 70, y: 30 },
  { to: '/settings', title: 'Settings', art: <svg />, x: 50, y: 90 },
];

describe('HelperTable', () => {
  it('lays each helper on the mat with a label, linking to its screen', () => {
    render(
      <MemoryRouter>
        <HelperTable helpers={helpers} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Dice' })).toHaveAttribute(
      'href',
      '/dice',
    );
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(screen.getByRole('heading', { name: 'Meeple' })).toBeVisible();
  });

  it('places an object where it lies on the mat', () => {
    render(
      <MemoryRouter>
        <HelperTable helpers={helpers} />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('link', { name: 'Dice' }).closest('li'),
    ).toHaveStyle({ left: '70%', top: '30%' });
  });
});
