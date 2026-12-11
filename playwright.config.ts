import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests against the running app (mock services, development only).
 * Uses the locally installed Google Chrome (channel "chrome"), so no browser download is needed.
 * In CI, install Chrome or switch to Playwright's bundled Chromium (`npx playwright install chromium`).
 */
const PORT = 5180;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 } }, testIgnore: /responsive\.spec/ },
    {
      name: "tablet",
      use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 820, height: 1180 }, hasTouch: true },
      testMatch: /responsive\.spec/,
    },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" }, testMatch: /responsive\.spec/ },
  ],
  webServer: {
    // --bypass-lock: allow this test server to run next to a developer's own `npm run dev` (different port).
    command: `npm run dev -- --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { VITE_USE_MOCK_API: "true" },
  },
});
