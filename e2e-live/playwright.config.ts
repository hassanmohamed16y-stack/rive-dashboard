import { defineConfig, devices } from "@playwright/test";

/**
 * Live check against the REAL admin dashboard and API (run on the server by
 * rive-backend/deploy/live-check.sh, which creates and later deletes temporary
 * accounts and data). Never part of CI.
 */
export default defineConfig({
  testDir: ".",
  // live-check.sh heavy → the long run; otherwise the quick 10 checks.
  testMatch: process.env.LC_MODE === "heavy" ? /heavy\.spec\.ts$/ : /live\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [["./reporter.cjs"]],
  outputDir: process.env.LC_OUT || "out",
  use: {
    baseURL: process.env.ADMIN_URL,
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
    screenshot: "only-on-failure",
    // A stuck click fails in 20s and names the button, instead of a bare 90s timeout.
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    ignoreHTTPSErrors: false,
    ...devices["Desktop Chrome"],
  },
});
