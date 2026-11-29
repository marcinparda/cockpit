import type { StoreEnvelope } from '../schemas';
import { createStoreMetaMock } from './storeMeta';

export function createStoreEnvelopeMock(
  overrides: Partial<StoreEnvelope> = {},
): StoreEnvelope {
  return {
    meta: createStoreMetaMock(),
    data: { hello: 'world' },
    ...overrides,
  };
}
