import { defineConfig } from "@playwright/test";

// The tests run against the stack `make demo-up` starts; they boot nothing themselves.
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.spec.ts",
  reporter: "list",
  use: { baseURL: process.env.FRONTEND_URL ?? "http://localhost:4400" },
});
