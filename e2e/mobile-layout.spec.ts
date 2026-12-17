import { test, expect } from "./fixtures";
import { orders, listOf, product, customer, coupon, category, zone } from "./data";

/**
 * Phone-size check (iPhone-width 375px): no page may scroll sideways. A wide table
 * must scroll inside its own box, never push the whole screen. Pages are filled with
 * real-looking rows so long tables are actually exercised.
 */

const PAGES = [
  "/dashboard/stats",
  "/dashboard/orders",
  "/dashboard/orders/ord-1",
  "/dashboard/products",
  "/dashboard/customers",
  "/dashboard/coupons",
  "/dashboard/categories",
  "/dashboard/shipping-zones",
  "/dashboard/stock",
  "/dashboard/returns",
  "/dashboard/expenses",
  "/dashboard/settings",
  "/dashboard/users",
  "/dashboard/inbox",
];

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

test.describe("شاشة الموبايل: مفيش سكرول بالعرض", () => {
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/admin/orders", listOf(orders));
    api.on("GET", "/admin/orders/:x", ({ params }) => orders.find((o) => o.id === params[0]) ?? orders[0]);
    api.on(
      "GET",
      "/admin/products",
      listOf([
        product(),
        product({ id: "p-2", name: "روب ستان طويل جداً باسم طويل علشان نختبر العرض", slug: "long-robe" }),
      ]),
    );
    api.on("GET", "/admin/customers", listOf([customer()]));
    api.on("GET", "/admin/coupons", listOf([coupon()]));
    api.on("GET", "/admin/categories", listOf([category()]));
    api.on("GET", "/admin/shipping-zones", listOf([zone()]));
    // Inbox: a long unbroken word (an e-mail / order link) must wrap, not push the screen.
    api.on("GET", "/admin/push/inbox", {
      items: [
        {
          id: "i1",
          kind: "auth.admin_login",
          level: "info",
          title: "دخول أدمن live-check-admin-123456@rive-live-check.invalid",
          body: "https://admin.riveeg.com/dashboard/orders/cmhm0x8k20001qz0l7a2b3c4d5e6",
          url: "/dashboard/orders",
          createdAt: "2026-11-05T18:00:00.000Z",
          unread: true,
        },
      ],
      unread: 1,
      lastReadAt: null,
    });
    api.on("POST", "/admin/push/inbox/read", {});
  });

  for (const path of PAGES) {
    test(path, async ({ page, api }) => {
      void api;
      await page.goto(path);
      await expect(page.locator("h1, h2").first()).toBeVisible({ timeout: 15000 });
      await page.waitForLoadState("networkidle");

      const overflow = await page.evaluate(() => {
        const root = document.scrollingElement || document.documentElement;
        const widest = [...document.querySelectorAll<HTMLElement>("body *")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
          })
          // ignore things inside their own horizontal scroller (tables) or deliberately off-screen (closed drawer)
          .filter((el) => {
            for (let p: HTMLElement | null = el.parentElement; p && p.tagName !== "MAIN"; p = p.parentElement) {
              const s = window.getComputedStyle(p);
              if (s.overflowX === "auto" || s.overflowX === "scroll" || s.overflowX === "hidden") return false;
              if (s.position === "fixed" && s.visibility !== "visible") return false;
            }
            const s = window.getComputedStyle(el);
            return s.position !== "fixed" && s.visibility === "visible";
          })
          .slice(0, 5)
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 3).join(".")}`);
        // <main> scrolls on its own, so check it too: sideways scrolling there is just as bad.
        const main = document.querySelector("main");
        return {
          scroll: Math.max(root.scrollWidth - root.clientWidth, main ? main.scrollWidth - main.clientWidth : 0),
          client: 0,
          widest,
        };
      });

      expect(
        overflow.scroll,
        `page is wider than the phone; widest: ${overflow.widest.join(", ")}`,
      ).toBeLessThanOrEqual(1);
    });
  }

  test("القائمة الجانبية مقفولة ومبتغطيش الصفحة", async ({ page, api }) => {
    void api;
    await page.goto("/dashboard/orders");
    await expect(page.locator("h1, h2").first()).toBeVisible({ timeout: 15000 });
    const box = await page.locator("aside").first().boundingBox();
    expect(box).not.toBeNull();
    // closed drawer sits completely outside the 375px screen
    expect(box!.x >= 375 || box!.x + box!.width <= 0).toBe(true);
  });
});
