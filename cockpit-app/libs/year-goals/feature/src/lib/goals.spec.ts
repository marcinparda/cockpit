import { describe, expect, it } from 'vitest';
import {
  createAverageGoalMock,
  createGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import {
  amountInMonth,
  amountTextInMonth,
  formatAmount,
  draftProblem,
  formatValue,
  parseValue,
  targetText,
  goalColor,
  groupByCategory,
  progressMonth,
  stepNames,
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

describe('parseValue', () => {
  it.each([
    ['1h', 60],
    ['1h 30m', 90],
    ['1h30', 90],
    ['50m', 50],
    ['50', 50],
    ['1:30', 90],
  ])('reads the duration %s', (text, minutes) => {
    expect(parseValue(text, 'duration')).toBe(minutes);
  });

  it.each(['abc', '1x', 'h', '-5', '1h 2h'])(
    'does not read %s as a duration',
    (text) => {
      expect(parseValue(text, 'duration')).toBeUndefined();
    },
  );

  it('reads a time of day as minutes since midnight', () => {
    expect(parseValue('8:30', 'time')).toBe(510);
    expect(parseValue('0:00', 'time')).toBe(0);
    expect(parseValue('23:50', 'time')).toBe(1430);
  });

  it.each(['24:00', '8', '8:60', 'late'])(
    'does not read %s as a time of day',
    (text) => {
      expect(parseValue(text, 'time')).toBeUndefined();
    },
  );

  it('reads a number, and an empty field as cleared', () => {
    expect(parseValue('2.5', 'number')).toBe(2.5);
    expect(parseValue('-1', 'number')).toBeUndefined();
    expect(parseValue('  ', 'duration')).toBeNull();
  });
});

describe('formatValue', () => {
  it('writes durations and times the way they are typed', () => {
    expect(formatValue(60, 'duration')).toBe('1h');
    expect(formatValue(90, 'duration')).toBe('1h 30m');
    expect(formatValue(50, 'duration')).toBe('50m');
    expect(formatValue(510, 'time')).toBe('8:30');
    expect(formatValue(0, 'time')).toBe('0:00');
    expect(formatValue(7.5, 'number')).toBe('7.5');
  });
});

describe('targetText', () => {
  it('says the target with its direction', () => {
    expect(targetText(createAverageGoalMock())).toBe('at most 1h');
    expect(
      targetText(
        createAverageGoalMock({
          direction: 'at_least',
          format: 'time',
          target: 510,
        }),
      ),
    ).toBe('at least 8:30');
  });
});

describe('draftProblem', () => {
  it('says what format is expected for an average', () => {
    const average = createAverageGoalMock();

    expect(draftProblem(average, 'a lot', '')).toBe(
      'Enter a duration such as 1h 30m or 50m',
    );
    expect(draftProblem(average, '50m', '')).toBeNull();
    expect(draftProblem(average, '', '')).toBeNull();
  });

  it('wants a value before a note on an average', () => {
    expect(draftProblem(createAverageGoalMock(), '', 'hm')).toMatch(
      /Add a value first/,
    );
  });
});

describe('validateGoalForm of an average', () => {
  const base = { name: 'Sleep', unit: '', startingAmount: '' };

  it('accepts a time of day of 0:00 and a duration, and says what is expected otherwise', () => {
    expect(
      validateGoalForm({
        ...base,
        type: 'average',
        format: 'time',
        target: '0:00',
      }),
    ).toEqual({});
    expect(
      validateGoalForm({
        ...base,
        type: 'average',
        format: 'duration',
        target: '1h',
      }),
    ).toEqual({});
    expect(
      validateGoalForm({
        ...base,
        type: 'average',
        format: 'duration',
        target: 'x',
      }).target,
    ).toMatch(/duration/);
  });
});

describe('steps of a goal', () => {
  const steps = { name: 'Holiday', target: '', unit: '', startingAmount: '' };

  it('splits the typed steps into names without blank lines', () => {
    expect(stepNames(' Book a trip\n\n  Pack \n')).toEqual([
      'Book a trip',
      'Pack',
    ]);
  });

  it('needs no target but at least one step', () => {
    expect(
      validateGoalForm({ ...steps, type: 'steps', steps: 'Book a trip' }),
    ).toEqual({});
    expect(
      validateGoalForm({ ...steps, type: 'steps', steps: ' \n ' }),
    ).toEqual({ steps: 'Add at least one step' });
  });

  it('leaves the steps of an existing goal to its page', () => {
    expect(validateGoalForm({ ...steps, type: 'steps' })).toEqual({});
  });
});

describe('amounts without floating-point noise', () => {
  it('formats amounts, targets and month fields tidily', () => {
    const goal = createGoalMock({
      type: 'counter',
      target: 0.1 + 0.2,
      unit: 'kg',
      months: [{ month: 1, amount: 0.1 + 0.2 }],
    });
    expect(formatAmount(goal, 0.1 + 0.2)).toBe('0.3 kg');
    expect(targetText(goal)).toBe('0.3 kg');
    expect(amountTextInMonth(goal, 1)).toBe('0.3');
  });
});
