import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  createGoalMock,
  createMonthlyGoalMock,
  createStepsGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import { act } from 'react';
import { useReachedGoal } from './useReachedGoal';

describe('useReachedGoal', () => {
  it('stays quiet on the first data, so a reload never celebrates', () => {
    const goal = createGoalMock({ id: 'a', achieved: true });
    const { result } = renderHook(() => useReachedGoal([goal], 2026));
    expect(result.current[0]).toBeNull();
  });

  it('names a counter that has just been reached, until cleared', () => {
    const before = createGoalMock({ id: 'a', name: 'Films', achieved: false });
    const after = createGoalMock({ id: 'a', name: 'Films', achieved: true });
    const { result, rerender } = renderHook(
      ({ goals }) => useReachedGoal(goals, 2026),
      { initialProps: { goals: [before] } },
    );

    rerender({ goals: [after] });
    expect(result.current[0]).toBe('Goal reached: Films');

    act(() => result.current[1]());
    expect(result.current[0]).toBeNull();
  });

  it('names a steps goal that has just been reached', () => {
    const before = createStepsGoalMock({ id: 's', name: 'Trip' });
    const after = { ...before, achieved: true };
    const { result, rerender } = renderHook(
      ({ goals }) => useReachedGoal(goals, 2026),
      { initialProps: { goals: [{ ...before, achieved: false }] } },
    );
    rerender({ goals: [after] });
    expect(result.current[0]).toBe('Goal reached: Trip');
  });

  it('celebrates a month that succeeded for a monthly goal', () => {
    const before = createMonthlyGoalMock({
      id: 'm',
      name: 'Gym',
      successful_months: 1,
    });
    const after = { ...before, successful_months: 2 };
    const { result, rerender } = renderHook(
      ({ goals }) => useReachedGoal(goals, 2026),
      { initialProps: { goals: [before] } },
    );
    rerender({ goals: [after] });
    expect(result.current[0]).toBe('Month succeeded: Gym');
  });

  it('does not celebrate a goal that was already achieved, or a new one', () => {
    const done = createGoalMock({ id: 'a', achieved: true });
    const { result, rerender } = renderHook(
      ({ goals }) => useReachedGoal(goals, 2026),
      { initialProps: { goals: [done] } },
    );
    rerender({
      goals: [done, createGoalMock({ id: 'b', achieved: true })],
    });
    expect(result.current[0]).toBeNull();
  });

  it('takes the first data of another year as a new baseline', () => {
    const open = createGoalMock({ id: 'a', achieved: false });
    const { result, rerender } = renderHook(
      ({ goals, year }) => useReachedGoal(goals, year),
      { initialProps: { goals: [open] as never, year: 2026 } },
    );
    rerender({ goals: [{ ...open, achieved: true }], year: 2025 });
    expect(result.current[0]).toBeNull();
  });
});
