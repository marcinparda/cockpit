import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoalReached } from './GoalReached';

function reducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe('GoalReached', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the banner with confetti, lets taps through and calls onDone once', () => {
    const onDone = vi.fn();
    const { container } = render(
      <GoalReached message="Goal reached: Films" onDone={onDone} />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Goal reached: Films');
    expect(container.querySelector('.fixed.inset-0')).toBeInTheDocument();
    expect(container.querySelectorAll('.pointer-events-none')).toHaveLength(2);

    act(() => void vi.advanceTimersByTime(3000));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows only the still banner with reduced motion', () => {
    reducedMotion(true);
    const { container } = render(
      <GoalReached message="Goal reached: Films" onDone={vi.fn()} />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Goal reached: Films');
    expect(container.querySelector('.inset-0.overflow-hidden')).toBeNull();
    expect(container.querySelector('style')).toBeNull();
  });
});
