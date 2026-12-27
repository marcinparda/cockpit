import { afterEach, describe, expect, it, vi } from 'vitest';
import { canUse3D } from './support';

const motion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
const webgl = (ok: boolean) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation((() => (ok ? {} : null)) as never);

describe('canUse3D', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is on with WebGL and normal motion', () => {
    motion(false);
    webgl(true);
    expect(canUse3D()).toBe(true);
  });

  it('is off when the system asks for reduced motion', () => {
    motion(true);
    webgl(true);
    expect(canUse3D()).toBe(false);
  });

  it('is off without WebGL, or when asking for it throws', () => {
    motion(false);
    webgl(false);
    expect(canUse3D()).toBe(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => {
        throw new Error('no');
      },
    );
    expect(canUse3D()).toBe(false);
  });
});
