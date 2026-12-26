/** Whether the system asks for less motion. */
export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' &&
  matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whether this device can draw WebGL. Checked on a throwaway canvas. */
function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** The dice are thrown in 3D only with WebGL and without reduced motion; otherwise the 2D dice show. */
export const canUse3D = () => !prefersReducedMotion() && hasWebGL();
