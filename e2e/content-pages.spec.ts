import { test, expect } from "./fixtures";
import { listOf, staticPage, template, workflow, customer, role, orders } from "./data";

test.describe("صفحات المحتوى والأتمتة", () => {
  test("الصفحات الثابتة: تعديل وحفظ", async ({ page, api }) => {
    api.on("GET", "/static-pages", [staticPage(), staticPage({ id: "sp-2", slug: "terms", titleAr: "الشروط" })]);
    api.on("PATCH", "/static-pages/:x", ({ body }) => staticPage(body));
    await page.goto("/dashboard/static-pages");
    await expect(page.getByText("سياسة الخصوصية").first()).toBeVisible();
    await page.getByRole("button", { name: "تعديل" }).first().click();
    const textareas = page.locator("textarea");
    await expect(textareas.first()).toBeVisible();
    await textareas.first().fill("نص جديد للسياسة");
    await page.getByRole("button", { name: /حفظ/ }).first().click();
    await expect.poll(() => api.sent("PATCH", /static-pages/).length).toBeGreaterThan(0);
    console.log("STATIC PAGE SAVE:", JSON.stringify(api.sent("PATCH", /static-pages/)[0]));
  });

  test("قوالب الرسائل: تعديل وحفظ", async ({ page, api }) => {
    api.on("GET", "/message-templates", [
      template(),
      template({ id: "mt-2", type: "order_shipped", subject: "تم شحن طلبك" }),
    ]);
    api.on("PATCH", "/message-templates/:x", ({ body }) => template(body));
    await page.goto("/dashboard/message-templates");
    await expect(page.getByText("شكراً لطلبك").first()).toBeVisible();
    await page.getByRole("button", { name: "تعديل القالب" }).first().click();
    const textareas = page.locator("textarea");
    await textareas.first().fill("نص رسالة جديد");
    await page.getByRole("button", { name: /حفظ/ }).first().click();
    await expect.poll(() => api.sent("PATCH", /message-templates/).length).toBeGreaterThan(0);
    console.log("TEMPLATE SAVE:", JSON.stringify(api.sent("PATCH", /message-templates/)[0]));
  });

  test("الأتمتة: تشغيل/إيقاف وتغيير مستوى الثقة", async ({ page, api }) => {
    api.on("GET", "/admin/automation/workflows", [workflow()]);
    api.on("PATCH", "/admin/automation/workflows/:x/toggle", workflow({ isActive: false }));
    api.on("PATCH", "/admin/automation/workflows/:x/trust-level", workflow({ trustLevel: "AUTO" }));
    await page.goto("/dashboard/automation");
    await expect(page.getByText("استرجاع السلة المتروكة").first()).toBeVisible();
    await page.locator('button[title="تعطيل السيناريو"]').first().click();
    await expect.poll(() => api.sent("PATCH", /toggle$/).length).toBe(1);
    expect(api.sent("PATCH", /toggle$/)[0].body).toEqual({ isActive: false });
    const sel = page.locator("main select").first();
    if (await sel.isVisible().catch(() => false)) {
      const vals = await sel.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
      await sel.selectOption(vals[vals.length - 1]);
      await expect.poll(() => api.sent("PATCH", /trust-level$/).length).toBe(1);
      expect(api.sent("PATCH", /trust-level$/)[0].body).toEqual({ trustLevel: vals[vals.length - 1] });
    }
  });

  test("العملاء: بحث وفلتر وفتح التفاصيل", async ({ page, api }) => {
    api.on("GET", "/admin/customers", ({ url }) => {
      const q = (url.searchParams.get("search") || "").trim();
      const all = [customer(), customer({ id: "cus-2", name: "سارة علي", email: "sara@example.com", tier: "VIP" })];
      return listOf(all.filter((c) => !q || c.name.includes(q)));
    });
    api.on("GET", "/admin/customers/:x", customer());
    api.on("GET", "/admin/customers/:x/orders", listOf(orders));
    api.on("GET", "/admin/customers/:x/activity", listOf([]));
    await page.goto("/dashboard/customers");
    await expect(page.getByText("منى أحمد").first()).toBeVisible();
    await page.locator("main select").first().selectOption("VIP");
    await expect.poll(() => api.sent("GET", /\/admin\/customers$/).some((r) => r.query.tier === "VIP")).toBe(true);
    await page
      .getByRole("link", { name: "التفاصيل" })
      .or(page.getByRole("button", { name: "التفاصيل" }))
      .first()
      .click();
    await page.waitForLoadState("networkidle");
    console.log("CUSTOMER URL:", page.url());
  });

  test("الأدوار: عرض وحفظ صلاحيات دور (بشكل رد الباك اند الحقيقي: object مجمّع بالقسم)", async ({ page, api }) => {
    api.on("GET", "/users", listOf([]));
    api.on("GET", "/roles", listOf([role({ permissions: [{ id: "perm-products.view", key: "products.view" }] })]));
    // نفس شكل PermissionsService.findAllPermissionsGrouped(): { [department]: [{ id, key, label, createdAt }] }
    api.on("GET", "/permissions", {
      products: [
        {
          id: "perm-products.edit",
          key: "products.edit",
          label: "تعديل المنتجات",
          createdAt: "2026-10-20T10:00:00.000Z",
        },
        {
          id: "perm-products.view",
          key: "products.view",
          label: "عرض المنتجات",
          createdAt: "2026-10-20T10:00:00.000Z",
        },
      ],
      orders: [
        { id: "perm-orders.view", key: "orders.view", label: "عرض الطلبات", createdAt: "2026-10-20T10:00:00.000Z" },
      ],
    });
    api.on("PUT", "/roles/:x/permissions", role());
    await page.goto("/dashboard/users");
    await page
      .getByText(/الأدوار والصلاحيات \(/)
      .first()
      .click();
    await page.locator('button[title="إدارة الصلاحيات"]').first().click();
    await expect(page.getByText("تعديل المنتجات")).toBeVisible();
    await expect(page.getByText("عرض الطلبات")).toBeVisible();
    await expect(page.getByText("لا توجد صلاحيات متاحة في النظام بعد")).toHaveCount(0);
    await page.getByText("عرض الطلبات").click();
    await page.getByRole("button", { name: "حفظ الصلاحيات" }).click();
    await expect.poll(() => api.sent("PUT", /\/roles\/[^/]+\/permissions$/).length).toBe(1);
    const body = api.sent("PUT", /\/roles\/[^/]+\/permissions$/)[0].body as { permissionIds: string[] };
    expect([...body.permissionIds].sort()).toEqual(["perm-orders.view", "perm-products.view"]);
  });
});
