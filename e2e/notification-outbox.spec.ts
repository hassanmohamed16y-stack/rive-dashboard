import { test, expect } from "./fixtures";

/**
 * WhatsApp / customer-notification outbox page against the contract-validating mock API (fixtures.ts):
 * every request the page sends must be a route + query + body the real backend accepts (e2e/contract.json).
 * It proves the page, not the backend: a MOCK answers. Real sending is never exercised.
 */
const base = {
  channel: "whatsapp",
  type: "payment_verified_late",
  attempts: 2,
  providerMessageId: null,
  sentAs: null,
  nextAttemptAt: null,
  resolvedNote: null,
  createdAt: "2026-11-15T10:00:00.000Z",
  updatedAt: "2026-11-15T10:05:00.000Z",
  sentAt: null,
};
const failed = {
  ...base,
  id: "ob-f",
  orderId: "o1",
  orderNumber: "RIV-100",
  status: "FAILED",
  lastError: "TEMPLATE_NOT_CONFIGURED",
};
const unknown = { ...base, id: "ob-u", orderId: "o2", orderNumber: "RIV-200", status: "UNKNOWN", lastError: "TIMEOUT" };
const sent = {
  ...base,
  id: "ob-s",
  orderId: "o3",
  orderNumber: "RIV-300",
  status: "SENT",
  lastError: null,
  providerMessageId: "wamid.ABCDEFGH123",
  sentAs: "template",
};
const rows = [failed, unknown, sent];
const summary = { counts: { PENDING: 0, SENDING: 0, SENT: 1, FAILED: 1, UNKNOWN: 1 }, needsAttention: 2 };
const list = (data: unknown[]) => ({
  data,
  unreadable: 0,
  meta: { page: 1, limit: 20, total: data.length, totalPages: 1 },
});
const URL_ = "/dashboard/notification-outbox";

test.beforeEach(async ({ api }) => {
  api.on("GET", "/admin/notification-outbox/summary", summary);
  api.on("GET", "/admin/notification-outbox", ({ url }) => {
    const s = url.searchParams.get("status");
    const order = url.searchParams.get("orderNumber");
    return list(rows.filter((r) => (!s || r.status === s) && (!order || r.orderNumber === order)));
  });
});

test('counts, the default "needs attention" view, and no action on a SENT row', async ({ page, api }) => {
  await page.goto(`${URL_}?filter=all`);
  await expect(page.getByTestId("outbox-count-UNKNOWN")).toHaveText("1");
  await expect(page.getByTestId("outbox-count-FAILED")).toHaveText("1");
  await expect(page.getByTestId("outbox-row-ob-s").getByTestId("outbox-provider-id")).toContainText(
    "wamid.ABCDEFGH123",
  );
  await expect(page.getByTestId("outbox-row-ob-s").getByTestId("outbox-requeue")).toHaveCount(0);
  await expect(page.getByTestId("outbox-row-ob-s").getByTestId("outbox-mark-delivered")).toHaveCount(0);
  await expect(page.getByTestId("outbox-row-ob-f").getByTestId("outbox-requeue")).toBeVisible();
  expect(api.sent("POST", /outbox/)).toHaveLength(0);
});

test("search by order number and status filter send the documented query", async ({ page, api }) => {
  await page.goto(`${URL_}?filter=all`);
  await page.getByRole("searchbox").or(page.locator("#outbox-order")).fill("RIV-200");
  await page.locator("#outbox-order").press("Enter");
  await expect(page.getByTestId("outbox-row-ob-u")).toBeVisible();
  await expect(page.getByTestId("outbox-row-ob-f")).toHaveCount(0);
  // The row assertions above can already hold before the search request leaves the page: wait for the request instead of racing it.
  await expect
    .poll(() => api.sent("GET", /^\/admin\/notification-outbox$/).some((r) => r.query.orderNumber === "RIV-200"))
    .toBe(true);
  await page.getByTestId("outbox-filter-FAILED").click();
  await expect(page.getByTestId("outbox-filter-FAILED")).toHaveAttribute("aria-selected", "true");
});

test("FAILED retry: a note is required, the request is the documented one, the list reloads", async ({ page, api }) => {
  api.on("POST", "/admin/notification-outbox/:x/requeue", { ok: true });
  await page.goto(`${URL_}?filter=FAILED`);
  await page.getByTestId("outbox-requeue").click();
  await expect(page.getByTestId("outbox-confirm")).toBeDisabled();
  await page.getByRole("dialog").locator("textarea, input[type=text]").first().fill("تم إعداد القالب");
  await page.getByTestId("outbox-confirm").click();
  await expect.poll(() => api.sent("POST", /requeue$/).length).toBe(1);
  const body = api.sent("POST", /requeue$/)[0].body;
  expect(body.note).toBe("تم إعداد القالب");
  expect(body.acceptPossibleDuplicate).toBeFalsy();
});

test('UNKNOWN: re-sending needs the duplicate risk accepted; "delivered" needs a provider message id', async ({
  page,
  api,
}) => {
  api.on("POST", "/admin/notification-outbox/:x/requeue", { ok: true });
  api.on("POST", "/admin/notification-outbox/:x/mark-delivered", { ok: true });
  await page.goto(`${URL_}?filter=UNKNOWN`);
  await expect(page.getByRole("note")).toBeVisible();
  await page.getByTestId("outbox-requeue").click();
  await page.getByRole("dialog").locator("textarea, input[type=text]").first().fill("العميلة تقول لم يصل");
  await expect(page.getByTestId("outbox-confirm")).toBeDisabled();
  await page.getByTestId("outbox-accept-duplicate").check();
  await expect(page.getByTestId("outbox-confirm")).toBeEnabled();
  await page.getByTestId("outbox-confirm").click();
  await expect.poll(() => api.sent("POST", /requeue$/).length).toBe(1);
  expect(api.sent("POST", /requeue$/)[0].body.acceptPossibleDuplicate).toBe(true);

  await page.getByTestId("outbox-mark-delivered").click();
  const dlg = page.getByRole("dialog");
  await dlg.locator("textarea, input[type=text]").first().fill("ظهرت في لوحة ميتا");
  await expect(page.getByTestId("outbox-confirm")).toBeDisabled(); // no evidence yet
  await dlg.locator("input[dir=ltr]").fill("not-a-wamid");
  await expect(page.getByTestId("outbox-confirm")).toBeDisabled();
  await dlg.locator("input[dir=ltr]").fill("wamid.HBgLMjAxMDEyMzQ1Njc4");
  await expect(page.getByTestId("outbox-confirm")).toBeEnabled();
  await page.getByTestId("outbox-confirm").click();
  await expect.poll(() => api.sent("POST", /mark-delivered$/).length).toBe(1);
  expect(api.sent("POST", /mark-delivered$/)[0].body.providerMessageId).toBe("wamid.HBgLMjAxMDEyMzQ1Njc4");
});

test("a backend refusal (409 duplicate risk) is shown, not swallowed", async ({ page, api }) => {
  api.on("POST", "/admin/notification-outbox/:x/requeue", () => ({
    __status: 409,
    body: { code: "OUTBOX_DUPLICATE_RISK", message: "x" },
  }));
  await page.goto(`${URL_}?filter=UNKNOWN`);
  await page.getByTestId("outbox-requeue").click();
  await page.getByRole("dialog").locator("textarea, input[type=text]").first().fill("x note");
  await page.getByTestId("outbox-accept-duplicate").check();
  await page.getByTestId("outbox-confirm").click();
  await expect(page.getByText(/تكرار|duplicate/i).first()).toBeVisible();
});

test("empty and error states", async ({ page, api }) => {
  api.on("GET", "/admin/notification-outbox", list([]));
  await page.goto(URL_);
  await expect(page.getByTestId("outbox-empty")).toBeVisible();
  api.on("GET", "/admin/notification-outbox", () => ({ __status: 500, body: { message: "boom" } }));
  await page.reload();
  await expect(page.getByTestId("outbox-error")).toBeVisible();
});

test("a role without orders.update_status sees the rows but no action button (the backend still enforces it)", async ({
  page,
  api,
}) => {
  api.on("GET", "/auth/me", {
    id: "u2",
    email: "s@example.com",
    name: "S",
    role: "ADMIN",
    roleName: "support",
    permissions: ["orders.view"],
  });
  await page.goto(`${URL_}?filter=all`);
  await expect(page.getByTestId("outbox-row-ob-f")).toBeVisible();
  await expect(page.getByTestId("outbox-requeue")).toHaveCount(0);
  await expect(page.getByTestId("outbox-mark-delivered")).toHaveCount(0);
});

test("a role without orders.view is denied", async ({ page, api }) => {
  api.on("GET", "/auth/me", {
    id: "u3",
    email: "i@example.com",
    name: "I",
    role: "ADMIN",
    roleName: "inventory",
    permissions: ["products.view"],
  });
  await page.goto(URL_);
  // P2b-S4-12: the route itself now needs orders.view, so the role is sent to its first allowed page and the
  // outbox page (with its own in-page denial, kept as a second layer) never even mounts.
  await expect(page).toHaveURL(/\/dashboard\/products/);
  await expect(page.getByTestId("outbox-denied")).toHaveCount(0);
  expect(api.sent("GET", /^\/admin\/notification-outbox/)).toHaveLength(0);
});

test.describe("layout", () => {
  test("Arabic is RTL; English is LTR", async ({ page }) => {
    await page.goto(URL_);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("h1").first()).toBeVisible();
  });

  test.describe("phone width", () => {
    test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    test("no sideways scroll, buttons reachable", async ({ page }) => {
      await page.goto(`${URL_}?filter=all`);
      await expect(page.getByTestId("outbox-row-ob-u")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
      await expect(page.getByTestId("outbox-row-ob-u").getByTestId("outbox-requeue")).toBeVisible();
    });
  });
});
