import { describe, expect, it, vi } from 'vitest';
import { openHabitDetail } from './habitDetail';

describe('openHabitDetail', () => {
  it('navigates to the detail page of a confirmed habit', () => {
    const navigate = vi.fn();
    openHabitDetail({ id: 'h1' }, navigate);
    expect(navigate).toHaveBeenCalledWith('/habits/h1');
  });

  it('does nothing for a pending habit', () => {
    const navigate = vi.fn();
    openHabitDetail({ id: 'temp', _pending: true }, navigate);
    expect(navigate).not.toHaveBeenCalled();
  });
});
