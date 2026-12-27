import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { StepsGoalCard } from './StepsGoalCard';

function setup(overrides: Partial<Parameters<typeof StepsGoalCard>[0]> = {}) {
  render(
    <MemoryRouter>
      <StepsGoalCard
        name="Holiday"
        done={1}
        total={4}
        achieved={false}
        color="#3b82f6"
        {...overrides}
      />
    </MemoryRouter>,
  );
}

describe('StepsGoalCard', () => {
  it('shows how many steps are done', () => {
    setup();

    expect(screen.getByText('1 of 4')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows a goal with one step as done or not done and ticks it off', () => {
    const onToggle = vi.fn();
    setup({ done: 0, total: 1, onToggle });

    expect(screen.getByText('Not done')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tick off Holiday' }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('shows an achieved one-step goal as done and offers to untick it', () => {
    setup({ done: 1, total: 1, achieved: true, onToggle: vi.fn() });

    expect(screen.getByText('Achieved')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Untick Holiday' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('marks a goal without progress and a past goal not achieved', () => {
    setup({ noProgress: true, notAchieved: true });

    expect(
      screen.getByRole('img', { name: 'No progress' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Not achieved')).toBeInTheDocument();
  });
});
