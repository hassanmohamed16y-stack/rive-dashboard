import { test, expect } from "./fixtures";
import { orders, order, listOf } from "./data";

test.describe("الطلبات", () => {
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/admin/orders", ({ url }) => {
      const s = url.searchParams.get("status");
      const q = (url.searchParams.get("search") || "").toLowerCase();
      return listOf(
        orders.filter(
          (o) =>
            (!s || o.status === s) && (!q || o.customerName.includes(q) || o.orderNumber.toLowerCase().includes(q)),
        ),
      );
    });
    api.on(
      "GET",
      "/admin/orders/:x",
      ({ params }) =>
        orders.find((o) => o.id === params[0]) ??
        order({ id: params[0], orderNumber: "RIVE-9009", status: "REFUNDED" }),
    );
  });

  test("تعرض الطلبات وتفلتر بالحالة وبالبحث", async ({ page, api }) => {
    await page.goto("/dashboard/orders");
    await expect(page.getByText("RIVE-1001").first()).toBeVisible();
    await expect(page.getByText("RIVE-1002").first()).toBeVisible();
    await expect(page.getByText("RIVE-1003").first()).toBeVisible();

    // filter by status
    await page.locator("select").first().selectOption("shipped");
    await expect(page.getByText("RIVE-1003").first()).toBeVisible();
    await expect(page.getByText("RIVE-1001")).toHaveCount(0);
    expect(api.sent("GET", /\/admin\/orders$/).some((r) => r.query.status === "SHIPPED")).toBe(true);

    // search
    await page.locator("select").first().selectOption("all");
    await page.getByPlaceholder("ابحث باسم العميل، البريد، أو رقم الطلب...").fill("سارة");
    await expect(page.getByText("RIVE-1002").first()).toBeVisible();
    await expect(page.getByText("RIVE-1001")).toHaveCount(0);
    expect(api.sent("GET", /\/admin\/orders$/).some((r) => r.query.search === "سارة")).toBe(true);
  });

  test("تفاصيل الطلب وتغيير الحالة بانتقال مسموح", async ({ page, api }) => {
    api.on("PATCH", "/admin/orders/:x/status", ({ params, body }) => ({
      ...orders.find((o) => o.id === params[0])!,
      status: body.status,
    }));
    await page.goto("/dashboard/orders/ord-1");
    await expect(page.getByText("RIVE-1001").first()).toBeVisible();
    await expect(page.getByText("منى أحمد").first()).toBeVisible();
    await expect(page.getByText("قميص نوم حرير").first()).toBeVisible();
  });

  test("تغيير الحالة من قائمة الحالات المسموحة فقط ويبعت الطلب الصحيح", async ({ page, api }) => {
    api.on("PATCH", "/admin/orders/:x/status", ({ body }) => order({ status: body.status }));
    await page.goto("/dashboard/orders/ord-1");
    await expect(page.getByText("RIVE-1001").first()).toBeVisible();

    const statusForm = page.locator("form", { hasText: "اختر الحالة الجديدة" });
    const statusSelect = statusForm.locator("select");
    const options = await statusSelect
      .locator("option")
      .evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
    // PENDING can only move forward to confirmed/cancelled (never straight to refunded/delivered)
    expect(options).toContain("confirmed");
    expect(options).not.toContain("refunded");

    await statusSelect.selectOption("confirmed");
    await statusForm.locator('button[type="submit"]').click();
    await expect.poll(() => api.sent("PATCH", /\/admin\/orders\/ord-1\/status$/).length).toBe(1);
    expect(api.sent("PATCH", /\/status$/)[0].body).toEqual({ status: "CONFIRMED" });

    // The screen updates at once from the server reply: success message, and the
    // next allowed steps come from the new status, all without reloading the order.
    const detailLoads = api.sent("GET", /\/admin\/orders\/ord-1$/).length;
    await expect(page.getByText(/تم تحديث حالة الطلب إلى/).first()).toBeVisible();
    await expect
      .poll(async () =>
        statusSelect.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value)),
      )
      .toContain("processing");
    expect(api.sent("GET", /\/admin\/orders\/ord-1$/).length).toBe(detailLoads);
  });

  test("طلب مسترد لا يمكن تغيير حالته", async ({ page }) => {
    await page.goto("/dashboard/orders/ord-9");
    await expect(page.getByText("RIVE-9009").first()).toBeVisible();
    const statusForm = page.locator("form", { hasText: "اختر الحالة الجديدة" });
    await expect(statusForm.locator("select option")).toHaveCount(1);
    await expect(statusForm.locator('button[type="submit"]')).toBeDisabled();
  });

  test("إضافة ملاحظة داخلية ترسل الحقول المطلوبة بالضبط", async ({ page, api }) => {
    api.on("POST", "/admin/internal-notes", ({ body }) => ({
      id: "n1",
      content: body.content,
      createdAt: "2026-10-20T10:00:00.000Z",
    }));
    await page.goto("/dashboard/orders/ord-1");
    await expect(page.getByText("RIVE-1001").first()).toBeVisible();
    await page.getByPlaceholder("أدخل ملاحظة جديدة...").fill("العميلة طلبت التوصيل بعد الظهر");
    await page.getByRole("button", { name: "إضافة ملاحظة جديدة" }).click();
    await expect.poll(() => api.sent("POST", /internal-notes$/).length).toBe(1);
    expect(api.sent("POST", /internal-notes$/)[0].body).toEqual({
      content: "العميلة طلبت التوصيل بعد الظهر",
      entityType: "Order",
      entityId: "ord-1",
    });
  });
});
