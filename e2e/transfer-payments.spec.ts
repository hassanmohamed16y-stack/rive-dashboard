import { test, expect } from "./fixtures";
import { order } from "./data";

test.describe("الدفع بالتحويل (إنستا باي / فودافون كاش)", () => {
  test("الإعدادات: تشغيل إنستا باي وفودافون كاش بالعنوان والرقم يبعت طلب يقبله الباك اند", async ({ page, api }) => {
    api.on("GET", "/auth/2fa/status", { enabled: false });
    api.on("GET", "/admin/settings/enforce-2fa", { enforce2FAGlobally: false });
    api.on("GET", "/admin/settings/alerts", { lowStockThreshold: 5 });
    api.on("GET", "/settings/site", { storeName: "RIVÉ", codEnabled: true });
    api.on("PATCH", "/settings/site", ({ body }) => body);
    await page.goto("/dashboard/settings");
    await page.waitForLoadState("networkidle");

    await page.getByLabel("عنوان إنستا باي").fill("rive@instapay");
    await page.getByRole("checkbox", { name: "إنستا باي" }).check();
    await page.getByLabel("رقم فودافون كاش").fill("010 1234 5678");
    await page.getByRole("checkbox", { name: "فودافون كاش" }).check();
    await page.locator("#store-settings-form").evaluate((f) => (f as HTMLFormElement).requestSubmit());

    await expect.poll(() => api.sent("PATCH", /\/settings\/site$/).length).toBe(1);
    const body = api.sent("PATCH", /\/settings\/site$/)[0].body;
    expect(body).toMatchObject({
      instapayEnabled: true,
      instapayAddress: "rive@instapay",
      vodafoneCashEnabled: true,
      vodafoneCashNumber: "01012345678",
    });
  });

  test("الإعدادات: تشغيل فودافون كاش من غير رقم يتمنع قبل الحفظ", async ({ page, api }) => {
    api.on("GET", "/auth/2fa/status", { enabled: false });
    api.on("GET", "/admin/settings/enforce-2fa", { enforce2FAGlobally: false });
    api.on("GET", "/admin/settings/alerts", { lowStockThreshold: 5 });
    api.on("GET", "/settings/site", { storeName: "RIVÉ" });
    await page.goto("/dashboard/settings");
    await page.waitForLoadState("networkidle");
    await page.getByRole("checkbox", { name: "فودافون كاش" }).check();
    await page.locator("#store-settings-form").evaluate((f) => (f as HTMLFormElement).requestSubmit());
    await expect(page.getByText("اكتب رقم فودافون كاش الأول قبل ما تشغّله.")).toBeVisible();
    expect(api.sent("PATCH", /\/settings\/site$/)).toHaveLength(0);
  });

  test("الطلب: صورة التحويل ظاهرة وزرار التأكيد يحوّل الطلب لمدفوع فوراً", async ({ page, api }) => {
    let paid = false;
    const transfer = () =>
      order({
        status: paid ? "PAID" : "PENDING",
        paymentStatus: paid ? "PAID" : "PENDING",
        paymentMethod: "INSTAPAY",
        paymentProofUrl: "https://res.cloudinary.com/demo/image/upload/proof.jpg",
        paymentProofAt: "2026-11-05T12:00:00.000Z",
      });
    api.on("GET", "/admin/orders/:x", () => transfer());
    api.on("PATCH", "/admin/orders/:x/confirm-transfer", () => {
      paid = true;
      return transfer();
    });
    await page.goto("/dashboard/orders/ord-1");
    const card = page.getByTestId("transfer-proof-card");
    await expect(card.getByRole("img", { name: "صورة التحويل" })).toBeVisible();
    await expect(card).toContainText("إنستا باي");
    await card.getByRole("button", { name: /تأكيد استلام الفلوس/ }).click();
    await expect.poll(() => api.sent("PATCH", /confirm-transfer$/).length).toBe(1);
    await expect(card.getByText(/الفلوس اتأكدت/)).toBeVisible();
    await expect(card.getByRole("button", { name: /تأكيد استلام الفلوس/ })).toHaveCount(0);
  });
});
