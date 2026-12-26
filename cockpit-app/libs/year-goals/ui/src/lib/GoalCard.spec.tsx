import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GoalCard } from './GoalCard';

function setup(overrides: Partial<Parameters<typeof GoalCard>[0]> = {}) {
  const onPlusOne = vi.fn();
  const onUndo = vi.fn();
  render(
    <GoalCard
      name="Films"
      total={14}
      target={30}
      unit="films"
      achieved={false}
      color="#3b82f6"
      canUndo
      onPlusOne={onPlusOne}
      onUndo={onUndo}
      {...overrides}
    />,
  );
  return { onPlusOne, onUndo };
}

describe('GoalCard', () => {
  it('shows the progress and what is left', () => {
    setup();

    expect(screen.getByRole('img', { name: '14 of 30' })).toBeInTheDocument();
    expect(screen.getByText('16 films to go')).toBeInTheDocument();
  });

  it('shows achieved instead of what is left', () => {
    setup({ total: 30, achieved: true });

    expect(screen.getByText('Achieved')).toBeInTheDocument();
  });

  it('calls +1 and undo', () => {
    const { onPlusOne, onUndo } = setup();

    fireEvent.click(screen.getByRole('button', { name: '+1 Films' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo +1 Films' }));

    expect(onPlusOne).toHaveBeenCalledOnce();
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it('disables undo when there is nothing to take back', () => {
    setup({ canUndo: false });

    expect(
      screen.getByRole('button', { name: 'Undo +1 Films' }),
    ).toBeDisabled();
  });
});
