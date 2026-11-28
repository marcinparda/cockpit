import { describe, it, expect } from 'vitest';
import { entryStatus } from './entryStatus';

const boolean = { type: 'boolean', target_value: undefined } as const;
const numeric = { type: 'numeric', target_value: 8 } as const;
const numericNoTarget = { type: 'numeric', target_value: undefined } as const;
const text = { type: 'text', target_value: undefined } as const;

describe('entryStatus', () => {
  it('is unlogged without an entry', () => {
    expect(entryStatus(boolean, undefined)).toBe('unlogged');
  });

  it('is notDone when the entry is marked false, on any type', () => {
    expect(
      entryStatus(numeric, { boolean_value: false, numeric_value: 10 }),
    ).toBe('notDone');
  });

  it('is done for a boolean entry marked true', () => {
    expect(entryStatus(boolean, { boolean_value: true })).toBe('done');
  });

  it('is done for a numeric entry at or over its target, unlogged below it', () => {
    expect(entryStatus(numeric, { numeric_value: 8 })).toBe('done');
    expect(entryStatus(numeric, { numeric_value: 7 })).toBe('unlogged');
  });

  it('is done for any numeric value when there is no target', () => {
    expect(entryStatus(numericNoTarget, { numeric_value: 0 })).toBe('done');
    expect(entryStatus(numericNoTarget, { numeric_value: null })).toBe(
      'unlogged',
    );
  });

  it('is done for a text entry with non-blank text', () => {
    expect(entryStatus(text, { text_value: 'Walked' })).toBe('done');
    expect(entryStatus(text, { text_value: '  ' })).toBe('unlogged');
  });
});
