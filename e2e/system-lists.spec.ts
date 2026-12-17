import { test, expect } from "./fixtures";

const items = [
  { id: "it-1", key: "S", labelAr: "صغير", labelEn: "Small", sortOrder: 1, isActive: true },
  { id: "it-2", key: "M", labelAr: "وسط", labelEn: "Medium", sortOrder: 2, isActive: true },
];

test.describe("القوائم المخصصة", () => {
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/system-lists/types", [{ key: "SIZE", label: "المقاسات", labelAr: "المقاسات" }]);
    api.on("GET", "/system-lists/:x/items", items);
  });

  test("عرض عناصر قائمة وإضافة عنصر جديد", async ({ page, api }) => {
    api.on("POST", "/system-lists/:x/items", ({ body }) => ({ id: "it-3", ...body, isActive: true }));
    await page.goto("/dashboard/system-lists");
    await expect(page.getByText("صغير").first()).toBeVisible();
    await page.locator("button:has(svg.lucide-plus)").first().click();
    const dialog = page.locator(".fixed.inset-0").last();
    const inputs = dialog.locator('input:not([type="checkbox"])');
    for (let i = 0; i < (await inputs.count()); i++) {
      const t = (await inputs.nth(i).getAttribute("type")) || "text";
      await inputs.nth(i).fill(t === "number" ? "3" : i === 0 ? "XL" : "كبير جداً");
    }
    await dialog.locator('button[type="submit"], form button.btn-primary').last().click();
    await expect.poll(() => api.sent("POST", /\/system-lists\/SIZE\/items$/).length).toBe(1);
    console.log("SYSTEM LIST ADD:", JSON.stringify(api.sent("POST", /items$/)[0].body));
  });
});
