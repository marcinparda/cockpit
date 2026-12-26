import { defineConfig } from "@playwright/test";

// `make demo-record`: drives the three scenarios against the stack `make demo-up` starts and writes the
// video and screenshots to ../media. Not part of `make check`.
export default defineConfig({
  testDir: "record",
  testMatch: "*.record.ts",
  reporter: "list",
  workers: 1,
  timeout: 120_000,
  use: { baseURL: process.env.FRONTEND_URL ?? "http://localhost:4400" },
});
