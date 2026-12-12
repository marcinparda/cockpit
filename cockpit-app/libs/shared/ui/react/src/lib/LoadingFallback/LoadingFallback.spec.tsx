import { render, screen } from '@testing-library/react';
import { LoadingFallback } from './LoadingFallback';

describe('LoadingFallback', () => {
  it('announces loading as a status', () => {
    render(<LoadingFallback />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('applies additional className', () => {
    render(<LoadingFallback className="h-96" />);
    expect(screen.getByRole('status')).toHaveClass('h-96');
  });
});
