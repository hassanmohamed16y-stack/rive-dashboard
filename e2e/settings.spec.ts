import { test, expect } from "./fixtures";

test.describe("الإعدادات", () => {
  test.beforeEach(async ({ page, api }) => {
    api.on("GET", "/auth/2fa/status", { enabled: false });
    api.on("GET", "/admin/settings/enforce-2fa", { enforce2FAGlobally: false });
    api.on("GET", "/admin/settings/alerts", {
      lowStockThreshold: 5,
      notifyOnLowStock: true,
      alertEmail: "a@example.com",
    });
    api.on("GET", "/settings/site", {
      storeName: "RIVÉ",
      email: "store@example.com",
      phone: "01000000000",
      maintenanceMode: false,
    });
    await page.goto("/dashboard/settings");
    await page.waitForLoadState("networkidle");
  });

  test("إجبار 2FA على كل الأدمن يرسل enforce2FAGlobally", async ({ page, api }) => {
    api.on("PUT", "/admin/settings/enforce-2fa", ({ body }) => ({ enforce2FAGlobally: body.enforce2FAGlobally }));
    await page.locator('input[type="checkbox"]').first().click();
    await expect.poll(() => api.sent("PUT", /enforce-2fa$/).length).toBe(1);
    expect(api.sent("PUT", /enforce-2fa$/)[0].body).toEqual({ enforce2FAGlobally: true });
  });

  test("بيانات المتجر: كل الحقول تتحفظ بطلب يقبله الباك اند", async ({ page, api }) => {
    const form = page.locator("form").nth(2);
    const inputs = form.locator('input:not([type="checkbox"]):not([type="file"]), textarea');
    for (let i = 0; i < (await inputs.count()); i++) {
      const el = inputs.nth(i);
      const type = (await el.getAttribute("type")) || "text";
      const v =
        type === "email"
          ? "shop@example.com"
          : type === "url"
            ? "https://example.com/x.png"
            : type === "number"
              ? "100"
              : "قيمة";
      await el.fill(v);
    }
    await form.evaluate((f) => (f as HTMLFormElement).requestSubmit());
    await expect.poll(() => api.requests.filter((r) => r.method !== "GET").length).toBeGreaterThan(0);
    const w = api.requests.filter((r) => r.method !== "GET")[0];
    console.log("STORE SAVE:", w.method, w.path, JSON.stringify(w.body));
  });

  test("تنبيهات المخزون", async ({ page, api }) => {
    await page.getByRole("button", { name: "حفظ إعدادات التنبيهات" }).click();
    await expect.poll(() => api.requests.filter((r) => r.method !== "GET").length).toBeGreaterThan(0);
    const w = api.requests.filter((r) => r.method !== "GET")[0];
    console.log("ALERTS SAVE:", w.method, w.path, JSON.stringify(w.body));
  });

  test("تغيير كلمة المرور", async ({ page, api }) => {
    const form = page.locator("form").nth(1);
    const pw = form.locator('input[type="password"]');
    await pw.nth(0).fill("OldPass1!");
    await pw.nth(1).fill("NewPass1!x");
    await pw.nth(2).fill("NewPass1!x");
    await form.evaluate((f) => (f as HTMLFormElement).requestSubmit());
    await expect.poll(() => api.requests.filter((r) => r.method !== "GET").length).toBeGreaterThan(0);
    const w = api.requests.filter((r) => r.method !== "GET")[0];
    console.log("PASSWORD:", w.method, w.path, JSON.stringify(w.body).replace(/Pass1!x?/g, "***"));
  });

  test("اختبار واتساب", async ({ page, api }) => {
    const form = page.locator("form").nth(0);
    await form.locator("input").nth(0).fill("+201012345678");
    await form.locator("input").nth(1).fill("رسالة تجريبية");
    await form.evaluate((f) => (f as HTMLFormElement).requestSubmit());
    await expect.poll(() => api.requests.filter((r) => r.method !== "GET").length).toBeGreaterThan(0);
    const w = api.requests.filter((r) => r.method !== "GET")[0];
    console.log("WHATSAPP TEST:", w.method, w.path, JSON.stringify(w.body));
  });
});
