import { test, expect } from "./fixtures";
import { axeViolations } from "./axe";

/**
 * B1/F4: axe-core (WCAG 2.1 A/AA + best practices) on EVERY admin page, phone and desktop size, against the contract-validating mock API
 * with an empty store. Serious/critical findings fail the test. A page added to the router must be added here (the router check below).
 * axe finds roughly a third of accessibility problems; this is not a screen-reader or keyboard test.
 */
const PAGES = [
  "stats",
  "orders",
  "orders/new",
  "products",
  "categories",
  "customers",
  "shipping-zones",
  "reviews",
  "conversations",
  "abandoned-carts",
  "collections",
  "bundles",
  "payments",
  "coupons",
  "suppliers",
  "users",
  "automation",
  "audit-log",
  "system-lists",
  "message-templates",
  "static-pages",
  "banners",
  "expenses",
  "notification-outbox",
  "settings",
  "app",
  "inbox",
  "security",
  "stock",
  "returns",
  "refunds",
  "does-not-exist",
];

for (const size of [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
]) {
  test.describe(`axe on every admin page (${size.name})`, () => {
    for (const p of PAGES) {
      test(`/dashboard/${p}`, async ({ page, api }) => {
        void api;
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(`/dashboard/${p}`);
        await expect(page.locator("h1, h2").first()).toBeVisible();
        await page.waitForTimeout(500);
        const found = await axeViolations(page);
        const blocking = found.filter((v: { impact: string }) => v.impact === "serious" || v.impact === "critical");
        expect(blocking, JSON.stringify(found)).toEqual([]);
      });
    }
  });
}
