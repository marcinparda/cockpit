import { describe, it, expect } from 'vitest';
import { parseStoreKey } from './storeKey';

describe('parseStoreKey', () => {
  it('splits a full key into prefix, category and key', () => {
    expect(parseStoreKey('cv:sections:intro')).toEqual({
      prefix: 'cv',
      category: 'sections',
      key: 'intro',
    });
  });

  it('keeps colons after the category inside the key', () => {
    expect(parseStoreKey('cv:sections:a:b')).toEqual({
      prefix: 'cv',
      category: 'sections',
      key: 'a:b',
    });
  });

  it('returns empty strings for missing parts', () => {
    expect(parseStoreKey('')).toEqual({ prefix: '', category: '', key: '' });
    expect(parseStoreKey('cv')).toEqual({
      prefix: 'cv',
      category: '',
      key: '',
    });
  });
});
