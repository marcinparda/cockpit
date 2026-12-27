import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/year-goals-data-access';
import { createStepsGoalMock } from '@cockpit-app/year-goals-data-access/testing';
import { StepsSection } from './StepsSection';

vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoalMutations: vi.fn(),
}));

const mutations = {
  addStep: { mutate: vi.fn() },
  changeStep: { mutate: vi.fn() },
  removeStep: { mutate: vi.fn() },
  reorderSteps: { mutate: vi.fn() },
};

const goal = createStepsGoalMock({
  steps: [
    { id: 'a', name: 'Book a trip', done_month: 2 },
    { id: 'b', name: 'Pack', done_month: null },
  ],
});

describe('StepsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dataAccess.useYearGoalMutations).mockReturnValue(
      mutations as never,
    );
    render(<StepsSection goal={goal} lastMonth={3} />);
  });

  it('ticks a step off and unticks it', () => {
    fireEvent.click(screen.getByRole('checkbox', { name: 'Done: Pack' }));
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Done: Book a trip' }),
    );

    expect(mutations.changeStep.mutate).toHaveBeenCalledWith({
      id: goal.id,
      stepId: 'b',
      done: true,
    });
    expect(mutations.changeStep.mutate).toHaveBeenCalledWith({
      id: goal.id,
      stepId: 'a',
      done: false,
    });
  });

  it('corrects the month of a done step, offering the months up to now', () => {
    const select = screen.getByRole('combobox', {
      name: 'Month of Book a trip',
    });
    expect(select.querySelectorAll('option')).toHaveLength(3);

    fireEvent.change(select, { target: { value: '1' } });

    expect(mutations.changeStep.mutate).toHaveBeenCalledWith({
      id: goal.id,
      stepId: 'a',
      done_month: 1,
    });
  });

  it('adds a step', () => {
    fireEvent.change(screen.getByLabelText('New step'), {
      target: { value: 'Buy tickets' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add step' }));

    expect(mutations.addStep.mutate).toHaveBeenCalledWith(
      { id: goal.id, name: 'Buy tickets' },
      expect.anything(),
    );
  });

  it('reorders and removes steps', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Move Pack up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Pack' }));

    expect(mutations.reorderSteps.mutate).toHaveBeenCalledWith({
      id: goal.id,
      stepIds: ['b', 'a'],
    });
    expect(mutations.removeStep.mutate).toHaveBeenCalledWith({
      id: goal.id,
      stepId: 'b',
    });
  });

  it('renames a step', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Rename Pack' }));
    fireEvent.change(screen.getByLabelText('Name of Pack'), {
      target: { value: 'Pack light' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(mutations.changeStep.mutate).toHaveBeenCalledWith(
      { id: goal.id, stepId: 'b', name: 'Pack light' },
      expect.anything(),
    );
  });
});
