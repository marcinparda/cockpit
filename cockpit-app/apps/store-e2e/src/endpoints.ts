/**
 * API paths the journey tests call directly to seed and read entries. A copy of
 * `STORE_ENDPOINTS.entry` (store-data-access) on purpose: Playwright runs this
 * helper in Node, and the data-access barrel pulls in the App's browser code.
 */
export const STORE_API_ENDPOINTS = {
  entry: (prefix: string, category: string, key: string) =>
    `/api/v1/store/${prefix}/${category}/${key}`,
} as const;
