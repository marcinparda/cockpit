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

  it('says how far ahead of the plan the goal is', () => {
    setup({ pace: { difference: 2 } });

    expect(screen.getByText('2 films ahead of the plan')).toBeInTheDocument();
  });

  it('says when the goal is right on the plan', () => {
    setup({ pace: { difference: 0 } });

    expect(screen.getByText('Right on the plan')).toBeInTheDocument();
  });

  it('says how far behind and how many a month are enough, gently', () => {
    setup({ pace: { difference: -3, neededPerMonth: 4.5 }, unit: 'films' });

    expect(
      screen.getByText(
        '3 films behind the plan. 4.5 films a month is enough to finish in time',
      ),
    ).toBeInTheDocument();
  });

  it('shows no Pace when none is given', () => {
    setup();

    expect(screen.queryByText(/the plan/)).not.toBeInTheDocument();
  });

  it('marks a goal without progress for screen readers', () => {
    setup({ noProgress: true });

    expect(
      screen.getByRole('img', { name: 'No progress' }),
    ).toBeInTheDocument();
  });

  it('shows a past goal as not achieved, without Pace', () => {
    setup({ notAchieved: true, pace: { difference: -3 } });

    expect(screen.getByText('Not achieved')).toBeInTheDocument();
    expect(screen.queryByText(/the plan/)).not.toBeInTheDocument();
  });
});
