import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useSettings } from './useSettings';

describe('useSettings', () => {
  beforeEach(() => localStorage.clear());

  it('starts with sound on', () => {
    const { result } = renderHook(() => useSettings());

    expect(result.current.soundOn).toBe(true);
  });

  it('keeps sound off for the next visit', () => {
    const first = renderHook(() => useSettings());
    act(() => first.result.current.setSoundOn(false));
    first.unmount();

    const next = renderHook(() => useSettings());

    expect(next.result.current.soundOn).toBe(false);
  });

  it('ignores a damaged stored value', () => {
    localStorage.setItem('meeple.settings', '{not json');

    const { result } = renderHook(() => useSettings());

    expect(result.current.soundOn).toBe(true);
  });
});
