import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { measureDuration } from './duration';

/** The audio element the browser would make, reduced to what `measureDuration` touches. */
class FakeAudio {
  static last: FakeAudio;
  duration = Number.NaN;
  preload = '';
  src = '';
  onloadedmetadata: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeAudio.last = this;
  }
  removeAttribute() {
    this.src = '';
  }
}

const file = new File(['x'], 'rules.mp3', { type: 'audio/mpeg' });

beforeEach(() => {
  vi.stubGlobal('Audio', FakeAudio);
  URL.createObjectURL = vi.fn(() => 'blob:rules');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('measureDuration', () => {
  it('reads the length from the file and lets go of it', async () => {
    const measured = measureDuration(file);
    FakeAudio.last.duration = 14.2;
    FakeAudio.last.onloadedmetadata?.();

    expect(await measured).toBe(14.2);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:rules');
  });

  it.each([Number.POSITIVE_INFINITY, 0])(
    'gives no length when the file reports %s',
    async (duration) => {
      const measured = measureDuration(file);
      FakeAudio.last.duration = duration;
      FakeAudio.last.onloadedmetadata?.();

      expect(await measured).toBeNull();
    },
  );

  it('gives no length when the browser cannot read the file', async () => {
    const measured = measureDuration(file);
    FakeAudio.last.onerror?.();

    expect(await measured).toBeNull();
  });

  it('gives up after five seconds', async () => {
    vi.useFakeTimers();
    const measured = measureDuration(file);

    await vi.advanceTimersByTimeAsync(5000);

    expect(await measured).toBeNull();
  });
});
