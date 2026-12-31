import type { GoalType } from '@cockpit-app/year-goals-data-access';

/**
 * What a goal type allows. Mirrors the API's goal types module
 * (`cockpit-api/src/services/year_goals/goal_types.py`), where the rules live.
 */

/** Steps have no target: they are ticked off one by one. */
export function hasTarget(type: GoalType): boolean {
  return type !== 'steps';
}

/** Steps are ticked off, never filled in per month. */
export function hasMonths(type: GoalType): boolean {
  return type !== 'steps';
}

/** Only a yearly counter adds up from a starting amount. */
export function hasStartingAmount(type: GoalType): boolean {
  return type === 'counter';
}

/** An average takes a typed value, not +1. */
export function takesPlusOne(type: GoalType): boolean {
  return type !== 'average';
}
