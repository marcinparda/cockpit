import { describe, expect, it } from 'vitest';
import { createGoalMock } from '@cockpit-app/year-goals-data-access/testing';
import {
  amountInMonth,
  goalColor,
  groupByCategory,
  progressMonth,
  validateGoalForm,
} from './goals';

describe('groupByCategory', () => {
  it('groups goals by category and puts goals without one last', () => {
    const films = createGoalMock({ name: 'Films', category_name: 'Culture' });
    const run = createGoalMock({ name: 'Run', category_name: null });
    const books = createGoalMock({ name: 'Books', category_name: 'Culture' });
    const gym = createGoalMock({ name: 'Gym', category_name: 'Health' });

    expect(groupByCategory([run, films, gym, books])).toEqual([
      { category: 'Culture', goals: [films, books] },
      { category: 'Health', goals: [gym] },
      { category: null, goals: [run] },
    ]);
  });

  it('returns nothing for no goals', () => {
    expect(groupByCategory([])).toEqual([]);
  });
});

describe('progressMonth', () => {
  const today = new Date(2026, 2, 15);

  it('is the current month in the current year', () => {
    expect(progressMonth(2026, today)).toBe(3);
  });

  it('is December in a past year and January in a later one', () => {
    expect(progressMonth(2025, today)).toBe(12);
    expect(progressMonth(2027, today)).toBe(1);
  });
});

describe('amountInMonth', () => {
  it('reads the month or zero', () => {
    const goal = createGoalMock({ months: [{ month: 3, amount: 2 }] });
    expect(amountInMonth(goal, 3)).toBe(2);
    expect(amountInMonth(goal, 4)).toBe(0);
  });
});

describe('goalColor', () => {
  it('cycles through the colours', () => {
    expect(goalColor(0)).toBe(goalColor(6));
    expect(goalColor(0)).not.toBe(goalColor(1));
  });
});

describe('validateGoalForm', () => {
  const valid = {
    name: '30 films',
    target: '30',
    unit: '',
    startingAmount: '',
  };

  it('accepts a goal with a name and a target', () => {
    expect(validateGoalForm(valid)).toEqual({});
  });

  it('says what is missing', () => {
    expect(validateGoalForm({ ...valid, name: ' ', target: '' })).toEqual({
      name: 'Name is required',
      target: 'Target is required',
    });
  });

  it('rejects a target that is not above zero', () => {
    expect(validateGoalForm({ ...valid, target: '0' }).target).toBe(
      'Target must be more than 0',
    );
  });

  it('rejects a negative starting amount', () => {
    expect(
      validateGoalForm({ ...valid, startingAmount: '-1' }).startingAmount,
    ).toBe('Starting amount can not be below 0');
  });
});
