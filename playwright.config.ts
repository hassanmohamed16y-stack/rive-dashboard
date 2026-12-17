import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright E2E Test Configuration for Rive Admin
 */
export default defineConfig({
  testDir: "./e2e",
  // login-order-flow.spec.ts needs a real running backend; set E2E_REAL_BACKEND=1 to include it
  testIgnore: process.env.E2E_REAL_BACKEND ? [] : ["**/login-order-flow.spec.ts"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:5173",
    trace: "on-first-retry",
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
  },
});
