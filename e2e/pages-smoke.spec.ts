import { test, expect } from "./fixtures";

/**
 * Smoke test for every admin page against the contract-validating mock API (see fixtures.ts).
 * The store is EMPTY (the state after demo data is cleaned). Each page must render a heading, throw no
 * uncaught JavaScript errors and send only requests the real backend accepts.
 */

const PAGES: Array<{ path: string; name: string }> = [
  { path: "/dashboard/stats", name: "الإحصائيات" },
  { path: "/dashboard/orders", name: "الطلبات" },
  { path: "/dashboard/products", name: "المنتجات" },
  { path: "/dashboard/categories", name: "الفئات" },
  { path: "/dashboard/customers", name: "العملاء" },
  { path: "/dashboard/shipping-zones", name: "الشحن" },
  { path: "/dashboard/reviews", name: "التقييمات" },
  { path: "/dashboard/conversations", name: "المحادثات" },
  { path: "/dashboard/abandoned-carts", name: "السلات المتروكة" },
  { path: "/dashboard/collections", name: "المجموعات" },
  { path: "/dashboard/bundles", name: "الحزم" },
  { path: "/dashboard/payments", name: "المدفوعات" },
  { path: "/dashboard/coupons", name: "الكوبونات" },
  { path: "/dashboard/suppliers", name: "الموردين" },
  { path: "/dashboard/users", name: "المستخدمين والأدوار" },
  { path: "/dashboard/automation", name: "الأتمتة" },
  { path: "/dashboard/audit-log", name: "سجل التدقيق" },
  { path: "/dashboard/system-lists", name: "القوائم" },
  { path: "/dashboard/message-templates", name: "قوالب الرسائل" },
  { path: "/dashboard/static-pages", name: "الصفحات الثابتة" },
  { path: "/dashboard/banners", name: "البانرات" },
  { path: "/dashboard/expenses", name: "المصروفات" },
  { path: "/dashboard/notification-outbox", name: "رسائل واتساب المعلقة" },
  { path: "/dashboard/settings", name: "الإعدادات" },
];

test.describe("Admin pages render with an empty store (contract-validated mock API)", () => {
  for (const { path, name } of PAGES) {
    test(`${name} — ${path}`, async ({ page, api }) => {
      void api;
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible({ timeout: 15000 });
      await page.waitForLoadState("networkidle");
    });
  }
});
