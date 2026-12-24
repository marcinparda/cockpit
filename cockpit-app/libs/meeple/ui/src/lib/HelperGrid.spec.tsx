import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { HelperGrid } from './HelperGrid';

const helpers = [
  { to: '/dice', title: 'Dice', description: 'Fair dice for Catan' },
  { to: '/settings', title: 'Settings', description: 'Sound and version' },
];

describe('HelperGrid', () => {
  it('shows one card per helper, each linking to its screen', () => {
    render(
      <MemoryRouter>
        <HelperGrid helpers={helpers} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Dice/ })).toHaveAttribute(
      'href',
      '/dice',
    );
    expect(screen.getByRole('link', { name: /Settings/ })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(screen.getByText('Fair dice for Catan')).toBeInTheDocument();
  });
});
