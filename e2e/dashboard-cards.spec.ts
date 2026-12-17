import { test, expect } from "./fixtures";
import { axeViolations } from "./axe";
import { orders, listOf } from "./data";

/** D1: stats cards with previous-period comparison, trend lines and tap-through (API validated against the backend contract). */
const metric = (current: number | null, previous: number | null, changePct: number | null) => ({
  current,
  previous,
  changePct,
  series: [8, 9, 10, 11, 12, 13, 14].map((d, i) => ({
    date: `2026-12-${String(d).padStart(2, "0")}`,
    value: [3, 5, 4, 8, 6, 9, current ?? 0][i],
  })),
});
const visits = {
  timeZone: "Africa/Cairo",
  period: "7d",
  from: "2026-12-10",
  to: "2026-12-16",
  days: 7,
  previous: { from: "2026-12-03", to: "2026-12-09" },
  consentOnly: true,
  minVisitorsForRate: 100,
  enoughData: true,
  metrics: {
    visitors: {
      current: 305,
      previous: 200,
      changePct: 52.5,
      series: [
        { date: "2026-12-10", value: 100 },
        { date: "2026-12-11", value: 205 },
      ],
    },
    pageViews: { current: 950, previous: 400, changePct: 137.5, series: [] },
    conversionRate: { current: 1.97, previous: 2, changePct: -1.5, series: [{ date: "2026-12-11", value: 1.5 }] },
  },
};

const breakdowns = {
  period: "7d",
  previous: { from: "2026-12-03", to: "2026-12-09" },
  topProducts: [{ key: "p1", label: "فستان حرير", current: 5, previous: 2, changePct: 150 }],
  topCities: [{ key: "Cairo", label: "Cairo", current: 550, previous: 200, changePct: 175 }],
  paymentSplit: [{ key: "COD", label: "COD", current: 2, previous: 2, changePct: 0, sharePct: 100 }],
  today: { day: "2026-12-16", revenue: 300, orders: 2, lastOrderAt: "2026-12-16T10:30:00.000Z" },
};

const kpis = {
  timeZone: "Africa/Cairo",
  period: "30d",
  from: "2026-11-17",
  to: "2026-12-16",
  days: 30,
  previous: { from: "2026-10-18", to: "2026-11-16" },
  metrics: {
    revenue: metric(12500.5, 10000, 25),
    orders: metric(42, 45, -6.7),
    averageOrderValue: metric(297.63, 222.2, 33.9),
    newCustomers: metric(17, 0, null),
    cancelledRate: metric(4.8, 2.1, 128.6),
    lowStock: { current: 3, previous: null, changePct: null, series: [] },
  },
};

test.describe("dashboard cards", () => {
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/admin/dashboard/kpis", kpis);
    api.on("GET", "/admin/dashboard/visits", visits);
    api.on("GET", "/admin/dashboard/breakdowns", breakdowns);
    api.on("GET", "/admin/orders", listOf(orders));
  });

  test("phone: one column, six cards, no sideways scroll; the period buttons are thumb-sized", async ({
    page,
    api,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard/stats");
    await expect(page.getByTestId("stats-cards")).toBeVisible();
    const xs = await page
      .getByTestId("stats-cards")
      .locator("> a")
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(xs).toHaveLength(6);
    expect(new Set(xs).size).toBe(1); // one column
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const h = await page.getByRole("button", { name: /^7/ }).evaluate((e) => e.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(40);
    await page.getByRole("button", { name: /^7/ }).click();
    await expect.poll(() => api.sent("GET", /dashboard\/kpis/).some((r) => r.query.period === "7d")).toBe(true);
    await page.screenshot({ path: "test-results/d1-mobile-390.png", fullPage: true });
  });

  test("desktop: three columns; the no-previous card shows a dash, not growth", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard/stats");
    await expect(page.getByTestId("stats-cards")).toBeVisible();
    const xs = await page
      .getByTestId("stats-cards")
      .locator("> a")
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(xs).size).toBe(3);
    await expect(page.getByTestId("card-new-customers-badge")).toHaveAttribute("data-direction", "none");
    await expect(page.getByTestId("card-revenue-badge")).toHaveAttribute("data-direction", "up");
    await expect(page.getByTestId("card-orders-badge")).toHaveAttribute("data-direction", "down");
    await page.screenshot({ path: "test-results/d1-desktop-1440.png", fullPage: true });
  });

  test("tapping the revenue card opens the orders list for the same days", async ({ page, api }) => {
    await page.goto("/dashboard/stats");
    await page.getByTestId("card-revenue").click();
    await expect(page).toHaveURL(/\/dashboard\/orders\?startDate=.*&endDate=/);
    await expect(page.getByTestId("orders-period-filter")).toBeVisible();
    await expect
      .poll(() => api.sent("GET", /admin\/orders$/).some((r) => !!r.query.startDate && !!r.query.endDate))
      .toBe(true);
  });

  test("D3: visitors and conversion cards show next to the others", async ({ page }) => {
    await page.goto("/dashboard/stats");
    await expect(page.getByTestId("visit-cards")).toBeVisible();
    await expect(page.getByTestId("card-visitors")).toBeVisible();
    await expect(page.getByTestId("card-conversion-badge")).toHaveAttribute("data-direction", "down");
  });

  test("D4: today at a glance and the three lists show", async ({ page }) => {
    await page.goto("/dashboard/stats");
    await expect(page.getByTestId("today-glance")).toBeVisible();
    await expect(page.getByTestId("top-products-row")).toHaveCount(1);
    await expect(page.getByTestId("top-cities")).toContainText("Cairo");
    await expect(page.getByTestId("payment-split")).toBeVisible();
  });

  test("a failed request shows the error with retry, never zeros", async ({ page, api }) => {
    api.on("GET", "/admin/dashboard/kpis", { __status: 500, body: { message: "x" } });
    await page.goto("/dashboard/stats");
    await expect(page.getByTestId("stats-cards-error")).toBeVisible();
    api.on("GET", "/admin/dashboard/kpis", kpis);
    api.on("GET", "/admin/dashboard/visits", visits);
    api.on("GET", "/admin/dashboard/breakdowns", breakdowns);
    await page.getByTestId("stats-cards-error").getByRole("button").click();
    await expect(page.getByTestId("stats-cards")).toBeVisible();
  });
});

test.describe("dashboard accessibility and notifications (axe)", () => {
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/admin/dashboard/kpis", kpis);
    api.on("GET", "/admin/dashboard/visits", visits);
    api.on("GET", "/admin/dashboard/breakdowns", breakdowns);
    api.on("GET", "/admin/dashboard/attention", {
      items: [
        {
          key: "ordersAwaitingConfirmation",
          count: 3,
          url: "/dashboard/orders?status=pending",
          oldestAt: "2026-12-16T08:00:00.000Z",
        },
        { key: "lowStock", count: 2, url: "/dashboard/stock" },
      ],
      total: 5,
      generatedAt: "2026-12-16T12:00:00.000Z",
    });
    api.on("GET", "/admin/push/inbox", {
      items: [
        {
          id: "n1",
          kind: "order.created",
          level: "info",
          title: "🛍️ طلب جديد",
          body: "RIV-1 | 1,500 ج.م",
          url: "/dashboard/orders/ord-1",
          createdAt: "2026-12-16T10:00:00.000Z",
          unread: true,
        },
      ],
      unread: 1,
      lastReadAt: null,
    });
  });

  test("the needs-attention block shows real counts and links to the page", async ({ page }) => {
    await page.goto("/dashboard/stats");
    await expect(page.getByTestId("attention-ordersAwaitingConfirmation")).toBeVisible();
    await page.getByTestId("attention-lowStock").click();
    await expect(page).toHaveURL(/\/dashboard\/stock/);
  });

  test("the bell opens the latest notifications and marks all as read", async ({ page, api }) => {
    await page.goto("/dashboard/stats");
    await page.locator('[data-testid="bell-button"]:visible').click();
    await expect(page.getByTestId("bell-item")).toHaveCount(1);
    await page.getByTestId("bell-mark-all").click();
    await expect.poll(() => api.sent("POST", /admin\/push\/inbox\/read/).length).toBe(1);
  });

  for (const size of [
    { name: "mobile", width: 390, height: 844 },
    { name: "desktop", width: 1440, height: 900 },
  ]) {
    test(`axe: no serious or critical violations on the dashboard (${size.name}), also with the bell open`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/dashboard/stats");
      await expect(page.getByTestId("stats-cards")).toBeVisible();
      await expect(page.getByTestId("attention-block")).toBeVisible();
      await page.locator('[data-testid="bell-button"]:visible').click();
      await expect(page.getByTestId("bell-panel")).toBeVisible();
      const found = await axeViolations(page);
      const blocking = found.filter((v: { impact: string }) => v.impact === "serious" || v.impact === "critical");
      expect(blocking, JSON.stringify(found, null, 1)).toEqual([]);
    });
  }
});
