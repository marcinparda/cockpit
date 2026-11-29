import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { getTiles } from './api';
import { createTileMock } from './mocks/tile';
import { useTiles } from './useTiles';

vi.mock('./api', () => ({
  getTiles: vi.fn(),
}));

const mockGetTiles = vi.mocked(getTiles);

describe('useTiles', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the Tiles from the API', async () => {
    mockGetTiles.mockResolvedValue([
      createTileMock({ key: 'a', sort_order: 0 }),
      createTileMock({ key: 'b', sort_order: 1 }),
    ]);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useTiles(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map((t) => t.key)).toEqual(['a', 'b']);
  });
});
