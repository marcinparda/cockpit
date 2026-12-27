import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgressPop } from './ProgressPop';

function reducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe('ProgressPop', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('plays nothing on the first render', () => {
    render(<ProgressPop value={3}>3</ProgressPop>);
    expect(screen.queryByTestId('progress-pop')).not.toBeInTheDocument();
  });

  it('flies a +1 off when the value goes up, and never catches a tap', () => {
    const { rerender } = render(<ProgressPop value={3}>3</ProgressPop>);
    rerender(<ProgressPop value={4}>4</ProgressPop>);

    const pop = screen.getByTestId('progress-pop');
    expect(pop).toHaveTextContent('+1');
    expect(pop).toHaveClass('pointer-events-none');
    expect(pop).toHaveAttribute('aria-hidden', 'true');
  });

  it('plays nothing when the value goes down', () => {
    const { rerender } = render(<ProgressPop value={3}>3</ProgressPop>);
    rerender(<ProgressPop value={2}>2</ProgressPop>);
    expect(screen.queryByTestId('progress-pop')).not.toBeInTheDocument();
  });

  it('moves nothing with reduced motion, and the new number still shows', () => {
    reducedMotion(true);
    const { rerender } = render(<ProgressPop value={3}>3</ProgressPop>);
    rerender(<ProgressPop value={4}>4</ProgressPop>);

    expect(screen.queryByTestId('progress-pop')).not.toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
  });
});
