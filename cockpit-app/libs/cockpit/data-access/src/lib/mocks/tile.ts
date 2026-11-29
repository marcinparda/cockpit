import type { Tile } from '../schemas';

export function createTileMock(overrides: Partial<Tile> = {}): Tile {
  const key = overrides.key ?? `tile-${crypto.randomUUID().slice(0, 8)}`;
  return {
    key,
    name: 'Tile',
    description: 'Tile description',
    icon: 'star',
    url: `https://${key}.example`,
    sort_order: 0,
    is_favorite: false,
    ...overrides,
  };
}
