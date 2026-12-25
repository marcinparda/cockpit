import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MonthPage } from './MonthPage';

describe('MonthPage', () => {
  it('shows an empty state', () => {
    render(<MonthPage />);

    expect(screen.getByRole('heading', { name: 'Month' })).toBeInTheDocument();
    expect(screen.getByText('Nothing to fill in')).toBeInTheDocument();
  });
});
