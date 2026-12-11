import { fileURLToPath } from "node:url";
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

/**
 * API tests run against REAL PostgreSQL and Redis (infra/docker), never mocks, because the
 * security properties under test (row-level security, grants, triggers) live in the database.
 * test/global-setup.ts recreates the test database and applies the migrations once per run.
 */
export default defineConfig({
  // SWC keeps decorator metadata, which Nest's dependency injection needs.
  plugins: [swc.vite({ module: { type: "es6" } })],
  resolve: {
    alias: { "@acharya/shared": fileURLToPath(new URL("../../src/shared/index.ts", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    setupFiles: ["test/setup-env.ts"],
    // One database: test files run one after another.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
