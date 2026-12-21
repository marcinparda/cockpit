import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getStorePrefixes,
  getStoreCategories,
  getStoreKeys,
  getStoreEntry,
  createOrUpdateStoreEntry,
  deleteStoreEntry,
} from './api';
import type { StoreWriteRequest } from './schemas';
import { queryKeys } from '@cockpit-app/shared-react-data-access';

/** Query options shared by the hooks and by imperative fetches of the same data. */
export const storeQueries = {
  prefixes: () =>
    queryOptions({
      queryKey: queryKeys.store.prefixes(),
      queryFn: getStorePrefixes,
    }),
  categories: (prefix: string) =>
    queryOptions({
      queryKey: queryKeys.store.categories(prefix),
      queryFn: () => getStoreCategories(prefix),
    }),
  keys: (prefix: string, category: string) =>
    queryOptions({
      queryKey: queryKeys.store.keys(prefix, category),
      queryFn: () => getStoreKeys(prefix, category),
    }),
  entry: (prefix: string, category: string, key: string) =>
    queryOptions({
      queryKey: queryKeys.store.entry(prefix, category, key),
      queryFn: () => getStoreEntry(prefix, category, key),
    }),
};

export function useStorePrefixes() {
  return useQuery(storeQueries.prefixes());
}

export function useStoreCategories(prefix: string) {
  return useQuery({
    ...storeQueries.categories(prefix),
    enabled: prefix.length > 0,
  });
}

export function useStoreKeys(prefix: string, category: string) {
  return useQuery({
    ...storeQueries.keys(prefix, category),
    enabled: prefix.length > 0 && category.length > 0,
  });
}

export function useStoreEntry(prefix: string, category: string, key: string) {
  return useQuery({
    ...storeQueries.entry(prefix, category, key),
    enabled: prefix.length > 0 && category.length > 0 && key.length > 0,
  });
}

/** Fetchers for a tree that loads a node's children only when it is expanded. */
export function useStoreTreeFetchers() {
  const queryClient = useQueryClient();
  return {
    fetchCategories: (prefix: string) =>
      queryClient.fetchQuery(storeQueries.categories(prefix)),
    fetchKeys: (prefix: string, category: string) =>
      queryClient.fetchQuery(storeQueries.keys(prefix, category)),
  };
}

export function useCreateOrUpdateStoreEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      prefix,
      category,
      key,
      body,
    }: {
      prefix: string;
      category: string;
      key: string;
      body: StoreWriteRequest;
    }) => createOrUpdateStoreEntry(prefix, category, key, body),
    onSuccess: (envelope, { prefix, category, key }) => {
      queryClient.setQueryData(
        queryKeys.store.entry(prefix, category, key),
        envelope,
      );
      queryClient.invalidateQueries({
        queryKey: queryKeys.store.keys(prefix, category),
      });
    },
  });
}

export function useDeleteStoreEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      prefix,
      category,
      key,
    }: {
      prefix: string;
      category: string;
      key: string;
    }) => deleteStoreEntry(prefix, category, key),
    onSuccess: (_result, { prefix, category, key }) => {
      queryClient.removeQueries({
        queryKey: queryKeys.store.entry(prefix, category, key),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.store.keys(prefix, category),
      });
    },
  });
}
