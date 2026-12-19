import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // PGlite boots a WASM Postgres per suite; allow headroom on busy CI machines.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
