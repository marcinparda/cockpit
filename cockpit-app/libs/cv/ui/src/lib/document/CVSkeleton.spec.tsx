import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CVSkeleton } from './CVSkeleton';

describe('CVSkeleton', () => {
  it('renders a busy placeholder', () => {
    const { container } = render(<CVSkeleton />);
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true');
  });
});
