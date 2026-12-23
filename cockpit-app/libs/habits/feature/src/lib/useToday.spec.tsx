import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/habits-data-access';
import { deviceTimeZone, todayIn } from './today';
import { useToday } from './useToday';

vi.mock('@cockpit-app/habits-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSettings: vi.fn(),
  useUpdateSettings: vi.fn(),
}));

const mutate = vi.fn();

function settings(state: object) {
  vi.mocked(dataAccess.useSettings).mockReturnValue(state as never);
}

describe('useToday', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dataAccess.useUpdateSettings).mockReturnValue({
      mutate,
    } as never);
  });

  it('is undefined while Settings load', () => {
    settings({ data: undefined, isLoading: true });
    const { result } = renderHook(() => useToday());
    expect(result.current).toBeUndefined();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('uses the saved timezone and leaves it alone', () => {
    settings({ data: { timezone: 'Pacific/Kiritimati' }, isLoading: false });
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe(todayIn('Pacific/Kiritimati'));
    expect(mutate).not.toHaveBeenCalled();
  });

  it('saves the device timezone once when none is saved, with nothing else', () => {
    settings({
      data: { timezone: null, reminder_time: '08:00:00' },
      isLoading: false,
    });
    const { rerender } = renderHook(() => useToday());
    rerender();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({ timezone: deviceTimeZone() });
  });

  it('stays usable on the device timezone when Settings fail to load', () => {
    settings({ data: undefined, isLoading: false, isError: true });
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe(todayIn(undefined));
    expect(mutate).not.toHaveBeenCalled();
  });
});
