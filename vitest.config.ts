import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

/** Unit + component tests (jsdom). Browser/end-to-end tests live in e2e/ and run with Playwright. */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      include: ["src/**/*.test.{ts,tsx}"],
      setupFiles: ["src/test/setup.ts"],
      // Mock services are on by default (VITE_USE_MOCK_API unset), matching development.
      restoreMocks: true,
      testTimeout: 15_000,
    },
  }),
);
