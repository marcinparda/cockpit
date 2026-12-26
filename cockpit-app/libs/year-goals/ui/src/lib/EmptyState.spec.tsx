import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('shows the title, the description and the action', () => {
    render(
      <EmptyState
        title="No goals yet"
        description="Plan the year to add goals."
        action={<button>Plan the year</button>}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'No goals yet' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Plan the year to add goals.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Plan the year' }),
    ).toBeInTheDocument();
  });

  it('shows no action when none is given', () => {
    render(<EmptyState title="Empty" description="Nothing here." />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
