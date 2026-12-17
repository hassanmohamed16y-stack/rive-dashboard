import { test, expect } from "./fixtures";
import { listOf, category, product, zone, collection, supplier, banner, expense } from "./data";
import type { Locator } from "@playwright/test";

/**
 * Generic edit + delete flows. Each page gets one sample row; we open its edit form, change every
 * field, submit, then delete it. The contract validator judges every request.
 */
const CASES = [
  { path: "/dashboard/categories", name: "فئة", list: "/categories", row: category() },
  { path: "/dashboard/products", name: "منتج", list: "/admin/products", row: product() },
  { path: "/dashboard/shipping-zones", name: "منطقة شحن", list: "/shipping-zones/admin", row: zone(), noDelete: true },
  { path: "/dashboard/collections", name: "مجموعة", list: "/admin/collections", row: collection() },
  { path: "/dashboard/suppliers", name: "مورد", list: "/admin/suppliers", row: supplier() },
  { path: "/dashboard/banners", name: "بانر", list: "/banners/admin", row: banner() },
  { path: "/dashboard/expenses", name: "مصروف", list: "/admin/expenses", row: expense() },
];

async function fillAll(scope: Locator) {
  const inputs = scope.locator(
    'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea',
  );
  for (let i = 0; i < (await inputs.count()); i++) {
    const el = inputs.nth(i);
    if (!(await el.isVisible()) || !(await el.isEditable())) continue;
    const type = (await el.getAttribute("type")) || "text";
    // P3-9 P2d-11: link fields (placeholder is a path or address) now only accept https/http or an in-site path
    const placeholder = (await el.getAttribute("placeholder")) || "";
    if (type === "text" && /^(\/|https?:\/\/)/.test(placeholder)) {
      await el.fill("/edited").catch(() => {});
      continue;
    }
    const value =
      type === "email"
        ? "new@example.com"
        : type === "number"
          ? "25"
          : type === "date"
            ? "2027-02-01"
            : type === "datetime-local"
              ? "2027-02-01T10:00"
              : type === "url"
                ? "https://example.com/n.jpg"
                : type === "password"
                  ? "Passw0rd!Aa"
                  : type === "tel"
                    ? "01099998888"
                    : "تعديل";
    await el.fill(value).catch(() => {});
  }
}

for (const c of CASES) {
  test.describe(`${c.name} — تعديل وحذف`, () => {
    test.beforeEach(({ api }) => {
      api.on("GET", c.list, listOf([c.row]));
    });

    test("تعديل", async ({ page, api }) => {
      await page.goto(c.path);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      const edit = page
        .locator(
          "button:has(svg.lucide-pencil), button:has(svg.lucide-square-pen), button:has(svg.lucide-edit), button:has(svg.lucide-edit-2), button:has(svg.lucide-edit-3)",
        )
        .first();
      await expect(edit, `edit button on ${c.path}`).toBeVisible({ timeout: 8000 });
      await edit.click();
      const dialog = page.locator('[role="dialog"], .fixed.inset-0').last();
      await expect(dialog).toBeVisible();
      await fillAll(dialog);
      const before = api.requests.length;
      await dialog.locator('button[type="submit"], form button.btn-primary').last().click();
      await page.waitForTimeout(800);
      const writes = api.requests.slice(before).filter((r) => r.method !== "GET");
      expect(writes.length, `${c.name}: edit form sent no write request`).toBeGreaterThan(0);
    });

    test("حذف", async ({ page, api }) => {
      test.skip(Boolean((c as { noDelete?: boolean }).noDelete), "لا يوجد حذف في هذه الصفحة");
      await page.goto(c.path);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      const del = page.locator("button:has(svg.lucide-trash-2), button:has(svg.lucide-trash)").first();
      await expect(del, `delete button on ${c.path}`).toBeVisible({ timeout: 8000 });
      await del.click();
      const before = api.requests.length;
      const confirm = page
        .locator(".fixed.inset-0 button")
        .filter({ hasText: /حذف|تأكيد|نعم/ })
        .last();
      await confirm.click({ timeout: 4000 });
      await page.waitForTimeout(800);
      const writes = api.requests.slice(before).filter((r) => r.method !== "GET");
      expect(
        writes.some((w) => w.method === "DELETE"),
        `${c.name}: delete sent no DELETE request`,
      ).toBe(true);
    });
  });
}
