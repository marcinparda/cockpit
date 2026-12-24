import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlanPage } from './PlanPage';

describe('PlanPage', () => {
  it('shows an empty state', () => {
    render(<PlanPage />);

    expect(
      screen.getByRole('heading', { name: 'Plan the year' }),
    ).toBeInTheDocument();
    expect(screen.getByText('No goals planned')).toBeInTheDocument();
  });
});
