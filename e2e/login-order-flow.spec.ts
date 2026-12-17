import { test, expect } from "@playwright/test";

test.describe("E2E Flow: Login -> View Products -> View Orders -> Order Detail", () => {
  test("Complete Admin Journey", async ({ page }) => {
    // 1. Visit Login page
    await page.goto("/login");
    await expect(page).toHaveTitle(/RIVÉ ADMIN|Rive Admin/i);

    // 2. Fill login form
    await page.fill('input[type="email"]', "admin@example.com");
    await page.fill('input[type="password"]', "AdminPass123!");
    await page.click('button[type="submit"]');

    // 3. Navigate to Products page
    await page.goto("/dashboard/products");
    await expect(page.locator("h1")).toContainText("كتالوج المنتجات والمخزون");

    // 4. Navigate to Orders page
    await page.goto("/dashboard/orders");
    await expect(page.locator("h1")).toContainText("إدارة الطلبات");

    // 5. Open Order Detail Page for first order
    const detailBtn = page.locator('button:has-text("التفاصيل")').first();
    if (await detailBtn.isVisible()) {
      await detailBtn.click();
      await expect(page.locator("h1")).toContainText("طلب");
    }
  });
});
