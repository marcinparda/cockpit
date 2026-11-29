import { vi, describe, it, expect, beforeEach } from 'vitest';
import { getTiles, setTileFavorite } from './api';
import { tilesSchema } from './schemas';
import { createTileMock } from './mocks/tile';

const { mockBaseApi } = vi.hoisted(() => ({
  mockBaseApi: {
    getRequest: vi.fn(),
    putRequest: vi.fn(),
    deleteRequest: vi.fn(),
  },
}));

vi.mock('@cockpit-app/common-shared-data-access', () => ({
  baseApi: mockBaseApi,
}));

describe('dashboard api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getTiles fetches the Tile list', async () => {
    const tiles = [createTileMock({ key: 'twodo' })];
    mockBaseApi.getRequest.mockResolvedValue(tiles);

    await expect(getTiles()).resolves.toEqual(tiles);
    expect(mockBaseApi.getRequest).toHaveBeenCalledWith(
      '/api/v1/dashboard/tiles',
      tilesSchema,
    );
  });

  it('setTileFavorite(true) PUTs the favorite', async () => {
    await setTileFavorite('twodo', true);

    expect(mockBaseApi.putRequest).toHaveBeenCalledWith(
      '/api/v1/dashboard/tiles/twodo/favorite',
      expect.anything(),
      {},
    );
    expect(mockBaseApi.deleteRequest).not.toHaveBeenCalled();
  });

  it('setTileFavorite(false) DELETEs the favorite', async () => {
    await setTileFavorite('twodo', false);

    expect(mockBaseApi.deleteRequest).toHaveBeenCalledWith(
      '/api/v1/dashboard/tiles/twodo/favorite',
      expect.anything(),
    );
    expect(mockBaseApi.putRequest).not.toHaveBeenCalled();
  });

  it('tilesSchema rejects a Tile without is_favorite', () => {
    const tile: Partial<ReturnType<typeof createTileMock>> = createTileMock();
    delete tile.is_favorite;

    expect(tilesSchema.safeParse([tile]).success).toBe(false);
  });
});
