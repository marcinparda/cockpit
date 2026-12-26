import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PeriodicGoalCard } from './PeriodicGoalCard';

function setup(
  overrides: Partial<Parameters<typeof PeriodicGoalCard>[0]> = {},
) {
  render(
    <MemoryRouter>
      <PeriodicGoalCard
        name="YouTube"
        value="50m"
        target="at most 1h"
        successful={7}
        monthsTotal={12}
        color="#3b82f6"
        {...overrides}
      />
    </MemoryRouter>,
  );
}

describe('PeriodicGoalCard', () => {
  it("shows this month's value next to the target and the successful months", () => {
    setup();

    expect(screen.getByText('50m')).toBeInTheDocument();
    expect(screen.getByText(/target at most 1h/)).toBeInTheDocument();
    expect(screen.getByText('7 of 12 months')).toBeInTheDocument();
  });

  it('shows a dash when the month has no record', () => {
    setup({ value: null });

    expect(screen.getByText('–')).toBeInTheDocument();
  });

  it('has no +1 without a handler', () => {
    setup();

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls +1 and undo of a monthly goal', () => {
    const onPlusOne = vi.fn();
    const onUndo = vi.fn();
    setup({ onPlusOne, onUndo, canUndo: true });

    fireEvent.click(screen.getByRole('button', { name: '+1 YouTube' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo +1 YouTube' }));

    expect(onPlusOne).toHaveBeenCalledOnce();
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it('marks a goal without progress', () => {
    setup({ noProgress: true });

    expect(
      screen.getByRole('img', { name: 'No progress' }),
    ).toBeInTheDocument();
  });
});
