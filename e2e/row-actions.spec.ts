import { test, expect } from "./fixtures";
import { listOf, coupon, zone, user, role } from "./data";

test.describe("إجراءات الصفوف الخاصة", () => {
  test("كوبون: تفعيل/إيقاف وحذف", async ({ page, api }) => {
    api.on("GET", "/admin/coupons", listOf([coupon()]));
    api.on("PATCH", "/admin/coupons/:x", ({ body }) => coupon(body));
    await page.goto("/dashboard/coupons");
    await expect(page.getByText("WELCOME10").first()).toBeVisible();
    await page.locator("button:has(svg.lucide-power)").first().click();
    await expect.poll(() => api.sent("PATCH", /\/admin\/coupons\/cp-1$/).length).toBe(1);
    expect(api.sent("PATCH", /\/admin\/coupons\/cp-1$/)[0].body).toEqual({ isActive: false });

    await page.locator("button:has(svg.lucide-trash-2)").first().click();
    await page
      .locator(".fixed.inset-0 button")
      .filter({ hasText: /حذف|تأكيد/ })
      .last()
      .click();
    await expect.poll(() => api.sent("DELETE", /\/admin\/coupons\/cp-1$/).length).toBe(1);
  });

  test("منطقة شحن: إيقاف ثم تفعيل", async ({ page, api }) => {
    api.on("GET", "/shipping-zones/admin", listOf([zone()]));
    api.on("PATCH", "/shipping-zones/:x/deactivate", zone({ isActive: false }));
    api.on("PATCH", "/shipping-zones/:x", ({ body }) => zone(body));
    await page.goto("/dashboard/shipping-zones");
    await expect(page.getByText("القاهرة").first()).toBeVisible();
    await page.locator("tbody tr button").first().click();
    await page.waitForTimeout(500);
    const writes = api.requests.filter((r) => r.method !== "GET");
    console.log("ZONE toggle:", writes.map((w) => `${w.method} ${w.path} ${JSON.stringify(w.body)}`).join(" | "));
    expect(writes.length).toBeGreaterThan(0);
  });

  test("مستخدم: تعديل ثم تعطيل", async ({ page, api }) => {
    api.on("GET", "/users", listOf([user()]));
    api.on("GET", "/roles", listOf([role()]));
    api.on("PATCH", "/users/:x", ({ body }) => user(body));
    api.on("PATCH", "/users/:x/disable", user({ isActive: false }));
    await page.goto("/dashboard/users");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("علا").first()).toBeVisible();
    const buttons = page.locator("tbody tr").first().locator("button");
    await buttons.nth(0).click();
    const dialog = page.locator(".fixed.inset-0").last();
    await expect(dialog).toBeVisible();
    const name = dialog.locator('input[type="text"]').first();
    await name.fill("علا محمد");
    await dialog.locator('button[type="submit"], form button.btn-primary').last().click();
    await expect.poll(() => api.sent("PATCH", /\/users\/usr-2$/).length).toBe(1);
    console.log("USER edit body:", JSON.stringify(api.sent("PATCH", /\/users\/usr-2$/)[0].body));

    await page.waitForTimeout(500);
    await page.locator("tbody tr").first().locator("button").nth(1).click();
    await page
      .locator(".fixed.inset-0 button")
      .filter({ hasText: /تعطيل|تأكيد|نعم/ })
      .last()
      .click();
    await expect.poll(() => api.sent("PATCH", /\/users\/usr-2\/disable$/).length).toBe(1);
  });

  test("كوبون: إنشاء بخصم مبلغ ثابت يرسل FIXED", async ({ page, api }) => {
    await page.goto("/dashboard/coupons");
    await page.locator("button:has(svg.lucide-plus)").first().click();
    const dialog = page.locator(".fixed.inset-0").last();
    await dialog
      .getByRole("button", { name: "مبلغ ثابت" })
      .or(dialog.locator("button:has(svg.lucide-dollar-sign)"))
      .first()
      .click();
    const text = dialog.locator('input[type="text"]').first();
    await text.fill("FIX100");
    await dialog.locator('input[type="number"]').first().fill("100");
    await dialog.locator('button[type="submit"], form button.btn-primary').last().click();
    await expect.poll(() => api.sent("POST", /\/admin\/coupons$/).length).toBe(1);
    expect(api.sent("POST", /\/admin\/coupons$/)[0].body).toMatchObject({ code: "FIX100", type: "FIXED", value: 100 });
  });
});
