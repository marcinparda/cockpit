import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NoProgressMark } from './NoProgressMark';

describe('NoProgressMark', () => {
  it('is announced as no progress', () => {
    render(<NoProgressMark />);

    expect(screen.getByRole('img', { name: 'No progress' })).toHaveTextContent(
      '💀',
    );
  });
});
