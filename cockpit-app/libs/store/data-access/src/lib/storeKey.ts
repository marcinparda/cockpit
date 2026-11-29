/** The three parts of a full `prefix:category:key` store key. */
export interface StoreKeyParts {
  prefix: string;
  category: string;
  key: string;
}

/**
 * Splits a full store key into its parts. Missing parts come back as `''`;
 * colons after the second one stay inside `key`.
 */
export function parseStoreKey(fullKey: string): StoreKeyParts {
  const [prefix = '', category = '', ...rest] = fullKey.split(':');
  return { prefix, category, key: rest.join(':') };
}
