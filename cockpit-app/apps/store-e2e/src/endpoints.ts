/** API paths the journey tests call directly to seed and read entries. */
export const STORE_API_ENDPOINTS = {
  entry: (prefix: string, category: string, key: string) =>
    `/api/v1/store/${prefix}/${category}/${key}`,
} as const;
