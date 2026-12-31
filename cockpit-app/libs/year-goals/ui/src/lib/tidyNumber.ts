/**
 * A number without floating-point noise: 0.1 + 0.2 reads as 0.3. It keeps 12
 * significant digits, more than a User types, and only changes what is shown,
 * never what is stored.
 */
export function tidyNumber(value: number): number {
  return Number.isFinite(value) ? Number(value.toPrecision(12)) : value;
}
