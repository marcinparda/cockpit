import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressRing } from './ProgressRing';

function dashOffset(fraction: number) {
  render(
    <ProgressRing fraction={fraction} color="red" label="x">
      7
    </ProgressRing>,
  );
  const offset = Number(
    screen.getByTestId('ring-progress').getAttribute('stroke-dashoffset'),
  );
  cleanup();
  return offset;
}

describe('ProgressRing', () => {
  it('is named for screen readers', () => {
    render(
      <ProgressRing fraction={0.5} color="red" label="14 of 30">
        14
      </ProgressRing>,
    );

    expect(screen.getByRole('img', { name: '14 of 30' })).toBeInTheDocument();
  });

  it('draws more of the ring the closer the goal is', () => {
    const empty = dashOffset(0);
    expect(empty).toBeGreaterThan(0);
    expect(dashOffset(1)).toBeCloseTo(0);
  });

  it('draws no more than a full ring', () => {
    expect(dashOffset(2)).toBeCloseTo(0);
  });
});
