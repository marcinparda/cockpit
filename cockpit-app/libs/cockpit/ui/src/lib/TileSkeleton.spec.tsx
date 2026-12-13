import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { TileSkeleton } from './TileSkeleton';

describe('TileSkeleton', () => {
  it('is hidden from assistive tech and has no link or button', () => {
    const { container } = render(<TileSkeleton />);

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('a, button')).toBeNull();
  });
});
