import { test, expect } from "./fixtures";
import { listOf, product } from "./data";
import type { Page, Locator } from "@playwright/test";

/**
 * Generic "create" flow on every page that has an add button: open the form, fill EVERY field with a
 * plausible value, submit, and let the contract validator judge the request the admin sends.
 */

const PAGES: Array<{ path: string; name: string }> = [
  { path: "/dashboard/products", name: "منتج" },
  { path: "/dashboard/categories", name: "فئة" },
  { path: "/dashboard/shipping-zones", name: "منطقة شحن" },
  { path: "/dashboard/collections", name: "مجموعة" },
  { path: "/dashboard/bundles", name: "حزمة" },
  { path: "/dashboard/coupons", name: "كوبون" },
  { path: "/dashboard/suppliers", name: "مورد" },
  { path: "/dashboard/users", name: "مستخدم" },
  { path: "/dashboard/banners", name: "بانر" },
  { path: "/dashboard/expenses", name: "مصروف" },
];

async function fillAll(scope: Locator, page: Page) {
  const inputs = scope.locator(
    'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea',
  );
  const n = await inputs.count();
  for (let i = 0; i < n; i++) {
    const el = inputs.nth(i);
    if (!(await el.isVisible()) || !(await el.isEditable())) continue;
    const type = (await el.getAttribute("type")) || "text";
    const tag = await el.evaluate((e) => e.tagName.toLowerCase());
    let value = "اختبار";
    if (type === "email") value = "test@example.com";
    else if (type === "number") value = "10";
    else if (type === "date") value = "2026-12-31";
    else if (type === "datetime-local") value = "2026-12-31T10:00";
    else if (type === "password") value = "Passw0rd!Aa";
    else if (type === "tel") value = "01012345678";
    else if (type === "url") value = "https://example.com/a.jpg";
    // P3-9 P2d-11: link fields (placeholder is a path or address) only accept https/http or an in-site path
    else if (type === "text" && /^(\/|https?:\/\/)/.test((await el.getAttribute("placeholder")) || ""))
      value = "/created";
    else if (tag === "input" && (await el.getAttribute("inputmode")) === "numeric") value = "10";
    await el.fill(value).catch(() => {});
  }
  const selects = scope.locator("select");
  const sn = await selects.count();
  for (let i = 0; i < sn; i++) {
    const sel = selects.nth(i);
    if (!(await sel.isVisible())) continue;
    const values = await sel
      .locator("option")
      .evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value).filter(Boolean));
    if (values.length) await sel.selectOption(values[0]).catch(() => {});
  }
  void page;
}

test.describe("نماذج الإضافة ترسل طلبات يقبلها الباك اند", () => {
  for (const { path, name } of PAGES) {
    test(`${name} — ${path}`, async ({ page, api }) => {
      api.on("GET", "/admin/products", listOf([product()]));
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.waitForLoadState("networkidle");

      const add = page.locator("main button:has(svg.lucide-plus), button:has(svg.lucide-plus)").first();
      await expect(add, "add button").toBeVisible();
      await add.click();

      const dialog = page.locator('[role="dialog"], .fixed.inset-0').last();
      await expect(dialog).toBeVisible();
      await fillAll(dialog, page);
      // bundles/collections let you pick products from a list
      await dialog
        .getByText("قميص نوم حرير")
        .first()
        .click({ timeout: 1500 })
        .catch(() => {});

      const before = api.requests.length;
      const submit = dialog.locator('button[type="submit"], form button.btn-primary').last();
      await submit.click();
      await page.waitForTimeout(800);
      const writes = api.requests.slice(before).filter((r) => r.method !== "GET");
      expect(writes.length, `${name}: the form sent no write request`).toBeGreaterThan(0);
    });
  }
});
