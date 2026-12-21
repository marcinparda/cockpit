import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { queryKeys } from '@cockpit-app/shared-react-data-access';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import {
  getStorePrefixes,
  getStoreCategories,
  getStoreKeys,
  getStoreEntry,
  createOrUpdateStoreEntry,
  deleteStoreEntry,
} from './api';
import {
  useStorePrefixes,
  useStoreCategories,
  useStoreKeys,
  useStoreEntry,
  useCreateOrUpdateStoreEntry,
  useDeleteStoreEntry,
  useStoreTreeFetchers,
} from './hooks';
import { createStoreEnvelopeMock } from './mocks/storeEnvelope';
import { createStoreMetaMock } from './mocks/storeMeta';

vi.mock('./api', () => ({
  getStorePrefixes: vi.fn(),
  getStoreCategories: vi.fn(),
  getStoreKeys: vi.fn(),
  getStoreEntry: vi.fn(),
  createOrUpdateStoreEntry: vi.fn(),
  deleteStoreEntry: vi.fn(),
}));

const mockGetStorePrefixes = getStorePrefixes as ReturnType<typeof vi.fn>;
const mockGetStoreCategories = getStoreCategories as ReturnType<typeof vi.fn>;
const mockGetStoreKeys = getStoreKeys as ReturnType<typeof vi.fn>;
const mockGetStoreEntry = getStoreEntry as ReturnType<typeof vi.fn>;
const mockCreateOrUpdateStoreEntry = createOrUpdateStoreEntry as ReturnType<
  typeof vi.fn
>;
const mockDeleteStoreEntry = deleteStoreEntry as ReturnType<typeof vi.fn>;

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

describe('store hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('useStorePrefixes: fetches and returns prefix list', async () => {
    mockGetStorePrefixes.mockResolvedValue(['a', 'b']);

    const { result } = renderHook(() => useStorePrefixes(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(['a', 'b']);
  });

  it('useStoreCategories: fetches categories when prefix is non-empty', async () => {
    mockGetStoreCategories.mockResolvedValue(['cat1']);

    const { result } = renderHook(() => useStoreCategories('pfx'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockGetStoreCategories).toHaveBeenCalledWith('pfx');
    expect(result.current.data).toEqual(['cat1']);
  });

  it('useStoreCategories: does not fetch when prefix is empty string', () => {
    const { result } = renderHook(() => useStoreCategories(''), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(mockGetStoreCategories).not.toHaveBeenCalled();
  });

  it('useStoreKeys: fetches keys when prefix and category are non-empty', async () => {
    mockGetStoreKeys.mockResolvedValue(['k1', 'k2']);

    const { result } = renderHook(() => useStoreKeys('pfx', 'cat'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockGetStoreKeys).toHaveBeenCalledWith('pfx', 'cat');
    expect(result.current.data).toEqual(['k1', 'k2']);
  });

  it('useStoreEntry: fetches entry when all params are non-empty', async () => {
    const envelope = createStoreEnvelopeMock({
      meta: createStoreMetaMock({ key: 'p:c:k', tags: [] }),
      data: {},
    });
    mockGetStoreEntry.mockResolvedValue(envelope);

    const { result } = renderHook(() => useStoreEntry('p', 'c', 'k'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(envelope);
  });

  it('useCreateOrUpdateStoreEntry: calls createOrUpdateStoreEntry with correct args', async () => {
    const envelope = createStoreEnvelopeMock({
      meta: createStoreMetaMock({ key: 'p:c:k', tags: [] }),
      data: { val: 1 },
    });
    mockCreateOrUpdateStoreEntry.mockResolvedValue(envelope);

    const { result } = renderHook(() => useCreateOrUpdateStoreEntry(), {
      wrapper: createWrapper(),
    });

    const body = { type: 'object', tags: [], data: { val: 1 } };
    result.current.mutate({ prefix: 'p', category: 'c', key: 'k', body });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockCreateOrUpdateStoreEntry).toHaveBeenCalledWith(
      'p',
      'c',
      'k',
      body,
    );
  });

  it('useDeleteStoreEntry: calls deleteStoreEntry with correct args', async () => {
    mockDeleteStoreEntry.mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteStoreEntry(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ prefix: 'p', category: 'c', key: 'k' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockDeleteStoreEntry).toHaveBeenCalledWith('p', 'c', 'k');
  });

  it('useStoreTreeFetchers: fetches categories and keys on demand', async () => {
    mockGetStoreCategories.mockResolvedValue(['cat1']);
    mockGetStoreKeys.mockResolvedValue(['p:cat1:k']);

    const { result } = renderHook(() => useStoreTreeFetchers(), {
      wrapper: createWrapper(),
    });

    await expect(result.current.fetchCategories('p')).resolves.toEqual([
      'cat1',
    ]);
    await expect(result.current.fetchKeys('p', 'cat1')).resolves.toEqual([
      'p:cat1:k',
    ]);
    expect(mockGetStoreCategories).toHaveBeenCalledWith('p');
    expect(mockGetStoreKeys).toHaveBeenCalledWith('p', 'cat1');
  });

  it('useCreateOrUpdateStoreEntry: puts the saved envelope in the entry cache', async () => {
    const client = new QueryClient();
    const envelope = createStoreEnvelopeMock({
      meta: createStoreMetaMock({ key: 'p:c:k' }),
      data: { val: 2 },
    });
    mockCreateOrUpdateStoreEntry.mockResolvedValue(envelope);

    const { result } = renderHook(() => useCreateOrUpdateStoreEntry(), {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client }, children),
    });

    result.current.mutate({
      prefix: 'p',
      category: 'c',
      key: 'k',
      body: { type: 'object', tags: [], data: { val: 2 } },
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(queryKeys.store.entry('p', 'c', 'k'))).toEqual(
      envelope,
    );
  });

  it('useDeleteStoreEntry: drops the deleted entry from the cache', async () => {
    const client = new QueryClient();
    client.setQueryData(
      queryKeys.store.entry('p', 'c', 'k'),
      createStoreEnvelopeMock(),
    );
    mockDeleteStoreEntry.mockResolvedValue(undefined);

    const { result } = renderHook(() => useDeleteStoreEntry(), {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client }, children),
    });

    result.current.mutate({ prefix: 'p', category: 'c', key: 'k' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(
      client.getQueryData(queryKeys.store.entry('p', 'c', 'k')),
    ).toBeUndefined();
  });
});
