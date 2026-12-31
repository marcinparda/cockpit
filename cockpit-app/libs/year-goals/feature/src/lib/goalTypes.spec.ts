import { describe, expect, it } from 'vitest';
import type { GoalType } from '@cockpit-app/year-goals-data-access';
import {
  hasMonths,
  hasStartingAmount,
  hasTarget,
  takesPlusOne,
} from './goalTypes';

const RULES: Record<
  GoalType,
  { target: boolean; months: boolean; starting: boolean; plusOne: boolean }
> = {
  counter: { target: true, months: true, starting: true, plusOne: true },
  monthly: { target: true, months: true, starting: false, plusOne: true },
  average: { target: true, months: true, starting: false, plusOne: false },
  steps: { target: false, months: false, starting: false, plusOne: true },
};

describe.each(Object.entries(RULES) as [GoalType, (typeof RULES)[GoalType]][])(
  'goal type %s',
  (type, rules) => {
    it('knows what it allows', () => {
      expect(hasTarget(type)).toBe(rules.target);
      expect(hasMonths(type)).toBe(rules.months);
      expect(hasStartingAmount(type)).toBe(rules.starting);
      expect(takesPlusOne(type)).toBe(rules.plusOne);
    });
  },
);
