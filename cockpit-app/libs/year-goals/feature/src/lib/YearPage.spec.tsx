import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { YearPage } from './YearPage';

describe('YearPage', () => {
  it('shows an empty state that leads to Plan the year', () => {
    render(
      <MemoryRouter>
        <YearPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Year' })).toBeInTheDocument();
    expect(screen.getByText('No goals yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan the year' })).toHaveAttribute(
      'href',
      '/plan',
    );
  });
});
