import { test, expect } from "./fixtures";
import { order } from "./data";

/**
 * Refunds: the list page, resolving an UNKNOWN attempt, and the card-refund action on an order, against the contract-validating MOCK API.
 * Shapes follow e2e/contract.json (GET /admin/refunds, /summary, POST /admin/orders/:x/refund, .../refunds/:x/resolve) and the admin
 * response types in src/api/refundsApi.ts. The contract's refund states are PENDING / PROCESSING / CONFIRMED / FAILED / UNKNOWN;
 * "in progress" below means PENDING or PROCESSING (no separate IN_PROGRESS state exists in the backend). Paymob is never contacted.
 */
const NOW = "2026-11-15T10:00:00.000Z";
const refund = (over: Record<string, unknown> = {}) => ({
  id: "rf-1",
  orderId: "ord-a",
  orderNumber: "RIVE-2001",
  status: "UNKNOWN",
  amountCents: 95000,
  amount: "950.00",
  currency: "EGP",
  paymobTransactionId: "tx-A-111",
  paymobRefundId: null,
  failureReason: null,
  requiresManualReview: true,
  reviewReason: "UNKNOWN_OUTCOME",
  legacy: false,
  requestedBy: { id: "u1", fullName: "Admin One" },
  createdAt: NOW,
  updatedAt: NOW,
  processingAt: NOW,
  completedAt: null,
  history: [],
  ...over,
});
const meta = (n: number) => ({ page: 1, limit: 20, total: n, totalPages: 1 });
const listBody = (rows: unknown[]) => ({ data: rows, meta: meta(rows.length) });
/**
 * The HTTP status each refund error code really has in the backend (rive-backend src/payment/paymob.service.ts). It is pinned there by
 * src/payment/refund-error-codes.contract.spec.ts, which fails when the service changes: keep this table identical to that one.
 * REFUND_OUTCOME_UNKNOWN has two statuses: 400 right after a fresh attempt could not be confirmed, 409 when a later request meets the UNKNOWN attempt.
 * The backend never answers 2xx with an UNKNOWN / FAILED refund: those are always errors with a code.
 */
const BACKEND_REFUND_ERRORS: Record<string, number[]> = {
  REFUND_FAILED: [400],
  REFUND_ALREADY_REFUNDED: [400],
  REFUND_PARTIAL_NOT_SUPPORTED: [400],
  REFUND_AMOUNT_MISMATCH: [400],
  REFUND_RETURN_ITEMS_INVALID: [400],
  REFUND_EXCEEDS_ORDER_TOTAL: [409],
  REFUND_RESOLUTION_UNVERIFIED: [400],
  REFUND_RESOLUTION_NOTE_REQUIRED: [400],
  REFUND_RESOLUTION_REFERENCE_REQUIRED: [400],
  REFUND_RESOLUTION_REFERENCE_CONFLICT: [400],
  REFUND_NOT_FOUND: [404],
  REFUND_IN_PROGRESS: [409],
  REFUND_OUTCOME_UNKNOWN: [400, 409],
  REFUND_KEY_REUSED: [409],
  REFUND_NOT_ALLOWED: [409],
  REFUND_NOT_RESOLVABLE: [409],
  REFUND_REFERENCE_IN_USE: [409],
};
/** A mock answer for a backend error. Refuses (at test time) a code/status pair the backend does not have. */
const backendError = (code: string, status: number, message = "refused") => {
  if (!BACKEND_REFUND_ERRORS[code]?.includes(status))
    throw new Error(
      `mock ${code} with HTTP ${status}: the backend does not send that (allowed: ${BACKEND_REFUND_ERRORS[code]})`,
    );
  return { __status: status, body: { statusCode: status, code, message } };
};
const summary = { counts: { UNKNOWN: 1, PENDING: 1, PROCESSING: 1, CONFIRMED: 1, FAILED: 1 }, needsReview: 2 };

const rows = [
  refund({ id: "rf-u", orderId: "ord-u", orderNumber: "RIVE-U", status: "UNKNOWN" }),
  refund({
    id: "rf-p",
    orderId: "ord-p",
    orderNumber: "RIVE-P",
    status: "PENDING",
    requiresManualReview: false,
    reviewReason: null,
    paymobTransactionId: "tx-P-222",
  }),
  refund({
    id: "rf-s",
    orderId: "ord-s",
    orderNumber: "RIVE-S",
    status: "PROCESSING",
    requiresManualReview: true,
    reviewReason: "STALE_PROCESSING",
    paymobTransactionId: "tx-S-333",
  }),
  refund({
    id: "rf-c",
    orderId: "ord-c",
    orderNumber: "RIVE-C",
    status: "CONFIRMED",
    requiresManualReview: false,
    reviewReason: null,
    paymobRefundId: "pr-444",
    paymobTransactionId: "tx-C-444",
    completedAt: NOW,
  }),
  refund({
    id: "rf-f",
    orderId: "ord-f",
    orderNumber: "RIVE-F",
    status: "FAILED",
    requiresManualReview: false,
    reviewReason: null,
    failureReason: "Paymob declined: insufficient balance",
    paymobTransactionId: "tx-F-555",
  }),
];

test.describe("refunds list", () => {
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/admin/refunds/summary", summary);
    api.on("GET", "/admin/refunds", ({ url }) => {
      const status = url.searchParams.getAll("status");
      const needs = url.searchParams.get("needsReview");
      return listBody(
        rows.filter(
          (r) =>
            (needs === "true" ? r.requiresManualReview : true) &&
            (status.length ? status.includes(r.status as string) : true),
        ),
      );
    });
  });

  test('every state is shown for what it is: UNKNOWN and stale attempts are never "confirmed"', async ({ page }) => {
    await page.goto("/dashboard/refunds?filter=all");
    const state = (id: string) => page.locator(`[data-refund-id="${id}"] [data-testid="refund-state"]`);
    await expect(state("rf-u")).toHaveAttribute("data-state", "unverified");
    await expect(state("rf-p")).toHaveAttribute("data-state", "automatic");
    await expect(state("rf-s")).toHaveAttribute("data-state", "investigate");
    await expect(state("rf-c")).toHaveAttribute("data-state", "confirmed");
    await expect(state("rf-f")).toHaveAttribute("data-state", "failed");
    // the words of the UNKNOWN row never say it was refunded
    await expect(state("rf-u")).not.toContainText("تم تأكيد الاسترداد");
    await expect(state("rf-u")).toContainText("تعذر التحقق");
    await expect(state("rf-c")).toContainText("تم تأكيد الاسترداد");
  });

  test("the backend fields are all visible: order, amount, Paymob ids, failure reason, review reason", async ({
    page,
  }) => {
    await page.goto("/dashboard/refunds?filter=all");
    const row = (id: string) => page.locator(`[data-refund-id="${id}"]`);
    await expect(row("rf-u")).toContainText("RIVE-U");
    await expect(row("rf-u").getByTestId("refund-amount")).toContainText("950");
    await expect(row("rf-u")).toContainText("tx-A-111");
    await expect(row("rf-u").getByTestId("refund-review-reason")).toBeVisible();
    await expect(row("rf-c")).toContainText("pr-444");
    await expect(row("rf-f")).toContainText("insufficient balance");
    await expect(row("rf-s").getByTestId("refund-review-reason")).toBeVisible();
    await expect(row("rf-p").getByTestId("refund-review-reason")).toHaveCount(0);
  });

  test("default view = needs review; filters send the documented query", async ({ page, api }) => {
    await page.goto("/dashboard/refunds");
    await expect(page.locator("[data-refund-id]")).toHaveCount(2);
    expect(api.sent("GET", /^\/admin\/refunds$/)[0].query.needsReview).toBe("true");
    await page.getByTestId("refund-filter-FAILED").click();
    await expect(page.locator("[data-refund-id]")).toHaveCount(1);
    expect(api.sent("GET", /^\/admin\/refunds$/).some((r) => r.query.status === "FAILED")).toBe(true);
  });

  test("loading, empty, error and denied states", async ({ page, api }) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    await page.route("**/api/v1/admin/refunds?*", async (route) => {
      await gate;
      await route.fallback();
    });
    api.on("GET", "/admin/refunds", listBody([]));
    await page.goto("/dashboard/refunds?filter=all");
    await expect(page.getByTestId("refunds-loading")).toBeVisible();
    release();
    await expect(page.getByTestId("refunds-empty")).toBeVisible();
    api.on("GET", "/admin/refunds", () => ({ __status: 500, body: { message: "boom" } }));
    await page.reload();
    await expect(page.getByTestId("refunds-error")).toBeVisible();
    api.on("GET", "/admin/refunds", () => ({ __status: 403, body: { message: "Forbidden" } }));
    await page.reload();
    await expect(page.getByTestId("refunds-denied")).toBeVisible();
  });
});

test.describe("refunds permissions (the backend still enforces them; this is what the screen offers)", () => {
  const as = (api: import("./fixtures").MockApi, roleName: string, permissions: string[]) =>
    api.on("GET", "/auth/me", { id: "u9", email: "x@example.com", name: "X", role: "ADMIN", roleName, permissions });
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/admin/refunds/summary", summary);
    api.on("GET", "/admin/refunds", listBody(rows));
  });

  test("refunds.view only: the list shows, the UNKNOWN row has no resolve button", async ({ page, api }) => {
    as(api, "support", ["refunds.view"]);
    await page.goto("/dashboard/refunds?filter=all");
    await expect(page.locator('[data-refund-id="rf-u"]')).toBeVisible();
    await expect(page.getByRole("button", { name: /تسجيل نتيجة/ })).toHaveCount(0);
  });

  test("refunds.view + refunds.resolve: only the UNKNOWN row offers it", async ({ page, api }) => {
    as(api, "finance", ["refunds.view", "refunds.resolve"]);
    await page.goto("/dashboard/refunds?filter=all");
    await expect(page.locator('[data-refund-id="rf-u"] button.btn-primary')).toHaveCount(1);
    for (const id of ["rf-p", "rf-s", "rf-c", "rf-f"])
      await expect(page.locator(`[data-refund-id="${id}"] button.btn-primary`)).toHaveCount(0);
  });

  test("no refunds.view: the route itself sends the user elsewhere and nothing is requested", async ({ page, api }) => {
    as(api, "inventory", ["products.view"]);
    await page.goto("/dashboard/refunds");
    // RoleContext maps /dashboard/refunds to refunds.view: the screen is not even rendered
    await expect(page).not.toHaveURL(/\/dashboard\/refunds/);
    await expect(page.getByTestId("refunds-page")).toHaveCount(0);
    expect(api.sent("GET", /^\/admin\/refunds/)).toHaveLength(0);
  });
});

test.describe("resolving an UNKNOWN refund", () => {
  test.beforeEach(async ({ api }) => {
    api.on("GET", "/auth/me", {
      id: "u9",
      email: "x@example.com",
      name: "X",
      role: "ADMIN",
      roleName: "finance",
      permissions: ["refunds.view", "refunds.resolve"],
    });
    api.on("GET", "/admin/refunds/summary", summary);
    api.on("GET", "/admin/refunds", listBody([rows[0]]));
  });
  const open = async (page: import("@playwright/test").Page) => {
    await page.goto("/dashboard/refunds?filter=UNKNOWN");
    await page.locator('[data-refund-id="rf-u"] button.btn-primary').click();
    await expect(page.getByTestId("refund-resolve-dialog")).toBeVisible();
  };

  test("the dialog shows which order and amount; saving needs verification, a note, and (for CONFIRMED) the Paymob reference", async ({
    page,
    api,
  }) => {
    api.on("POST", "/admin/orders/:x/refunds/:x/resolve", ({ body }) => ({ status: body.outcome, replayed: false }));
    await open(page);
    await expect(page.getByTestId("resolve-order")).toHaveText("RIVE-U");
    await expect(page.getByTestId("resolve-amount")).toContainText("950");
    const save = page.getByRole("button", { name: "حفظ القرار" });
    await expect(save).toBeDisabled();
    await page.locator('input[value="CONFIRMED"]').check();
    await page.locator("#refund-resolution-note").fill("Seen as refunded in the Paymob dashboard");
    await page.locator("input[type=checkbox]").check();
    await expect(save).toBeDisabled(); // CONFIRMED still needs the reference
    await page.locator("#refund-paymob-reference").fill("pr-777");
    await expect(save).toBeEnabled();
    await save.click();
    await expect.poll(() => api.sent("POST", /\/resolve$/).length).toBe(1);
    const sent = api.sent("POST", /\/resolve$/)[0];
    expect(sent.path).toBe("/admin/orders/ord-u/refunds/rf-u/resolve");
    expect(sent.body).toEqual({
      outcome: "CONFIRMED",
      note: "Seen as refunded in the Paymob dashboard",
      paymobReference: "pr-777",
      confirmVerified: true,
    });
  });

  test("FAILED carries no Paymob reference", async ({ page, api }) => {
    api.on("POST", "/admin/orders/:x/refunds/:x/resolve", ({ body }) => ({ status: body.outcome, replayed: false }));
    await open(page);
    await page.locator('input[value="FAILED"]').check();
    await page.locator("#refund-resolution-note").fill("Not present in the Paymob refunds list");
    await page.locator("input[type=checkbox]").check();
    await page.getByRole("button", { name: "حفظ القرار" }).click();
    await expect.poll(() => api.sent("POST", /\/resolve$/).length).toBe(1);
    expect(api.sent("POST", /\/resolve$/)[0].body).toEqual({
      outcome: "FAILED",
      note: "Not present in the Paymob refunds list",
      confirmVerified: true,
    });
  });

  for (const [name, status, code] of [
    ["409 already resolved by someone else", 409, "REFUND_NOT_RESOLVABLE"],
    ["409 the Paymob reference is already used", 409, "REFUND_REFERENCE_IN_USE"],
    ["404 refund not found for this order", 404, "REFUND_NOT_FOUND"],
    ["400 verification missing", 400, "REFUND_RESOLUTION_UNVERIFIED"],
  ] as const) {
    test(`${name} (HTTP ${status}, ${code}): shown as a refusal, not as saved`, async ({ page, api }) => {
      api.on("POST", "/admin/orders/:x/refunds/:x/resolve", () => backendError(code, status));
      await open(page);
      await page.locator('input[value="FAILED"]').check();
      await page.locator("#refund-resolution-note").fill("Not present in the Paymob refunds list");
      await page.locator("input[type=checkbox]").check();
      const answer = page.waitForResponse((r) => /\/resolve$/.test(r.url()) && r.request().method() === "POST");
      await page.getByRole("button", { name: "حفظ القرار" }).click();
      const res = await answer;
      expect(res.status()).toBe(status);
      expect((await res.json()).code).toBe(code);
      const box = page.getByTestId("resolve-result");
      await expect(box).toBeVisible();
      await expect(box).not.toHaveAttribute("data-kind", "resolved");
      expect(api.sent("POST", /\/resolve$/)).toHaveLength(1); // never re-sent automatically
    });
  }

  test('a server error is "ambiguous" (check before trying again), never saved', async ({ page, api }) => {
    api.on("POST", "/admin/orders/:x/refunds/:x/resolve", () => ({ __status: 500, body: { message: "boom" } }));
    await open(page);
    await page.locator('input[value="FAILED"]').check();
    await page.locator("#refund-resolution-note").fill("Not present in the Paymob refunds list");
    await page.locator("input[type=checkbox]").check();
    await page.getByRole("button", { name: "حفظ القرار" }).click();
    await expect(page.getByTestId("resolve-result")).toHaveAttribute("data-kind", "ambiguous");
  });
});

test.describe("refunding an order (card payment)", () => {
  const orderA = (over: Record<string, unknown> = {}) =>
    order({
      id: "ord-a",
      orderNumber: "RIVE-2001",
      status: "CONFIRMED",
      paymentStatus: "PAID",
      paymentMethod: "ONLINE",
      paymobTransactionId: "tx-A-111",
      totalAmount: 950,
      refunds: [],
      returns: [],
      refundEligibility: { allowed: true, code: null, returnId: null },
      ...over,
    });
  const orderB = () =>
    order({
      id: "ord-b",
      orderNumber: "RIVE-2002",
      status: "CONFIRMED",
      paymentStatus: "PAID",
      paymentMethod: "ONLINE",
      paymobTransactionId: "tx-B-222",
      totalAmount: 400,
      refunds: [],
      returns: [],
      refundEligibility: { allowed: true, code: null, returnId: null },
    });
  const refundButton = (page: import("@playwright/test").Page) =>
    page.locator("button:has(svg.lucide-refresh-cw)").first();
  const confirmRefund = (page: import("@playwright/test").Page) =>
    page.getByRole("button", { name: "تأكيد الاسترجاع" });

  test("a confirmed refund: one POST (no amount, the server decides) and an Idempotency-Key; shown as success; the order is reloaded", async ({
    page,
    api,
  }) => {
    let current = orderA();
    api.on("GET", "/admin/orders/ord-a", () => current);
    api.on("POST", "/admin/orders/:x/refund", () => {
      current = orderA({
        status: "REFUNDED",
        paymentStatus: "REFUNDED",
        refunds: [
          refund({
            id: "rf-n",
            status: "CONFIRMED",
            requiresManualReview: false,
            reviewReason: null,
            paymobRefundId: "pr-1",
            completedAt: NOW,
          }),
        ],
      });
      return { status: "CONFIRMED", refundId: "rf-n", refundedAmount: 950 };
    });
    const keys: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/refund$/.test(r.url())) keys.push(r.headers()["idempotency-key"] ?? "");
    });
    await page.goto("/dashboard/orders/ord-a");
    await refundButton(page).click();
    await confirmRefund(page).click();
    await expect(page.getByTestId("refund-outcome")).toHaveAttribute("data-tone", "success");
    expect(api.sent("POST", /\/refund$/)).toHaveLength(1);
    // batch 3.2: no amount is sent; the server decides what the refund is worth
    expect(api.sent("POST", /\/refund$/)[0].body).toEqual({});
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^admin-refund-[0-9a-f-]{36}$/);
    await expect(page.getByTestId("order-refund-attempts")).toBeVisible();
  });

  for (const status of [400, 409] as const) {
    test(`REFUND_OUTCOME_UNKNOWN (HTTP ${status}) is a warning, never success; the UNKNOWN attempt then blocks a second refund`, async ({
      page,
      api,
    }) => {
      let current = orderA();
      api.on("GET", "/admin/orders/ord-a", () => current);
      api.on("POST", "/admin/orders/:x/refund", () => {
        current = orderA({ refunds: [refund({ id: "rf-n", status: "UNKNOWN" })] }); // the backend wrote the UNKNOWN row before answering
        return backendError("REFUND_OUTCOME_UNKNOWN", status, "Could not confirm the refund with Paymob");
      });
      await page.goto("/dashboard/orders/ord-a");
      await refundButton(page).click();
      const answer = page.waitForResponse((r) => /\/refund$/.test(r.url()) && r.request().method() === "POST");
      await confirmRefund(page).click();
      const res = await answer;
      expect(res.status()).toBe(status);
      expect((await res.json()).code).toBe("REFUND_OUTCOME_UNKNOWN");
      const notice = page.getByTestId("refund-outcome");
      await expect(notice).toHaveAttribute("data-tone", "warning");
      await expect(notice).toContainText("تعذر تأكيد الاسترداد مع Paymob");
      await expect(notice).not.toContainText("تم تأكيد الاسترداد:");
      await expect(page.locator('[data-refund-id="rf-n"] [data-testid="refund-state"]')).toHaveAttribute(
        "data-state",
        "unverified",
      );
      await expect(page.getByTestId("order-refund-blocked")).toBeVisible();
      await expect(refundButton(page)).toBeDisabled();
      expect(api.sent("POST", /\/refund$/)).toHaveLength(1); // not re-sent
    });
  }

  test("an order that already has an open attempt cannot be refunded again (no request is sent)", async ({
    page,
    api,
  }) => {
    api.on(
      "GET",
      "/admin/orders/ord-a",
      orderA({ refunds: [refund({ status: "PROCESSING", requiresManualReview: false, reviewReason: null })] }),
    );
    await page.goto("/dashboard/orders/ord-a");
    await expect(page.getByTestId("order-refund-blocked")).toBeVisible();
    await expect(refundButton(page)).toBeDisabled();
    await refundButton(page)
      .click({ force: true })
      .catch(() => undefined);
    expect(api.sent("POST", /\/refund$/)).toHaveLength(0);
  });

  test("a refund the backend says is not allowed (no approved return) is blocked with its reason", async ({
    page,
    api,
  }) => {
    api.on(
      "GET",
      "/admin/orders/ord-a",
      orderA({
        status: "DELIVERED",
        refundEligibility: { allowed: false, code: "REFUND_REQUIRES_APPROVED_RETURN", returnId: null },
      }),
    );
    await page.goto("/dashboard/orders/ord-a");
    await expect(page.getByTestId("refund-unavailable")).toBeVisible();
    await expect(refundButton(page)).toBeDisabled();
  });

  for (const [code, status, tone, text] of [
    ["REFUND_ALREADY_REFUNDED", 400, "warning", "تم استرداد هذا الطلب بالفعل"],
    ["REFUND_IN_PROGRESS", 409, "warning", "قيد التنفيذ"],
    ["REFUND_KEY_REUSED", 409, "error", "يتعارض مع طلب سابق"],
    ["REFUND_PARTIAL_NOT_SUPPORTED", 400, "error", "الاسترداد الجزئي"],
    ["REFUND_FAILED", 400, "error", "رفض Paymob"],
    ["REFUND_NOT_ALLOWED", 409, "error", "لم يُرسل طلب الاسترداد"],
  ] as const) {
    test(`${code} (HTTP ${status}) is shown as ${tone} with its own message, never as success, and is not re-sent`, async ({
      page,
      api,
    }) => {
      api.on("GET", "/admin/orders/ord-a", orderA());
      api.on("POST", "/admin/orders/:x/refund", () => backendError(code, status));
      await page.goto("/dashboard/orders/ord-a");
      await refundButton(page).click();
      const answer = page.waitForResponse((r) => /\/refund$/.test(r.url()) && r.request().method() === "POST");
      await confirmRefund(page).click();
      const res = await answer;
      expect(res.status()).toBe(status);
      expect((await res.json()).code).toBe(code);
      const notice = page.getByTestId("refund-outcome");
      await expect(notice).toHaveAttribute("data-tone", tone);
      await expect(notice).toContainText(text);
      await expect(notice).not.toContainText("تم تأكيد الاسترداد:");
      expect(api.sent("POST", /\/refund$/)).toHaveLength(1); // never re-sent automatically
    });
  }

  test('an answer the screen cannot classify (HTTP 500 without a code, or a dropped connection) is "ambiguous": check before trying again, never success, not re-sent', async ({
    page,
    api,
  }) => {
    api.on("GET", "/admin/orders/ord-a", orderA());
    api.on("POST", "/admin/orders/:x/refund", () => ({
      __status: 500,
      body: { statusCode: 500, message: "Internal server error" },
    }));
    await page.goto("/dashboard/orders/ord-a");
    await refundButton(page).click();
    await confirmRefund(page).click();
    const notice = page.getByTestId("refund-outcome");
    await expect(notice).toHaveAttribute("data-tone", "warning");
    await expect(notice).toContainText("لم نحصل على رد واضح");
    expect(api.sent("POST", /\/refund$/)).toHaveLength(1);
  });

  test("the same Idempotency-Key is kept after an unconfirmed answer and replaced after a final one (the backend replays by key)", async ({
    page,
    api,
  }) => {
    api.on("GET", "/admin/orders/ord-a", orderA());
    const keys: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/refund$/.test(r.url())) keys.push(r.headers()["idempotency-key"] ?? "");
    });
    let n = 0;
    api.on("POST", "/admin/orders/:x/refund", () =>
      ++n === 1
        ? { __status: 500, body: { statusCode: 500, message: "Internal server error" } }
        : backendError("REFUND_FAILED", 400),
    );
    await page.goto("/dashboard/orders/ord-a");
    for (let i = 0; i < 3; i++) {
      await refundButton(page).click();
      await confirmRefund(page).click();
      await expect(page.getByTestId("refund-outcome")).toBeVisible();
      await expect.poll(() => keys.length).toBe(i + 1);
      await page
        .getByRole("button", { name: /إغلاق|dismiss/i })
        .first()
        .click()
        .catch(() => undefined);
    }
    expect(keys[1]).toBe(keys[0]); // after the unclear 500 the retry uses the same key
    expect(keys[2]).not.toBe(keys[1]); // after the final REFUND_FAILED a new attempt gets a new key
  });

  test.describe("orders.refund (the screen offers the action only to those who have it; the backend decides)", () => {
    const as = (api: import("./fixtures").MockApi, permissions: string[]) =>
      api.on("GET", "/auth/me", {
        id: "u7",
        email: "r@example.com",
        name: "R",
        role: "ADMIN",
        roleName: "custom",
        permissions,
      });

    test("orders.view + orders.refund: the action is offered and sends one request", async ({ page, api }) => {
      as(api, ["orders.view", "orders.refund"]);
      api.on("GET", "/admin/orders/ord-a", orderA());
      api.on("POST", "/admin/orders/:x/refund", {
        success: true,
        orderId: "ord-a",
        refundId: "rf-n",
        status: "CONFIRMED",
        refundedAmount: 950,
      });
      await page.goto("/dashboard/orders/ord-a");
      await expect(page.getByTestId("order-refund-button")).toBeEnabled();
      await refundButton(page).click();
      await confirmRefund(page).click();
      await expect(page.getByTestId("refund-outcome")).toHaveAttribute("data-tone", "success");
      expect(api.sent("POST", /\/refund$/)).toHaveLength(1);
    });

    test("orders.view only: the order is visible, the refund action is disabled with its reason and nothing can be sent", async ({
      page,
      api,
    }) => {
      as(api, ["orders.view"]);
      api.on("GET", "/admin/orders/ord-a", orderA());
      await page.goto("/dashboard/orders/ord-a");
      const btn = page.getByTestId("order-refund-button");
      await expect(btn).toBeVisible();
      await expect(btn).toBeDisabled();
      await expect(btn).toHaveAttribute("title", /صلاحية/);
      await btn.click({ force: true }).catch(() => undefined);
      await expect(page.getByRole("button", { name: "تأكيد الاسترجاع" })).toHaveCount(0);
      expect(api.sent("POST", /\/refund$/)).toHaveLength(0);
    });

    test("no orders.view: the order page is not shown and nothing is requested", async ({ page, api }) => {
      as(api, ["products.view"]);
      api.on("GET", "/admin/orders/ord-a", orderA());
      await page.goto("/dashboard/orders/ord-a");
      await expect(page).not.toHaveURL(/\/dashboard\/orders\/ord-a/);
      expect(api.sent("GET", /^\/admin\/orders\/ord-a$/)).toHaveLength(0);
      expect(api.sent("POST", /\/refund$/)).toHaveLength(0);
    });

    test("the backend is the final judge: it answers 403 to a user the screen believed allowed; shown as not sent, never success, not re-sent", async ({
      page,
      api,
    }) => {
      as(api, ["orders.view", "orders.refund"]); // e.g. the role was changed meanwhile
      api.on("GET", "/admin/orders/ord-a", orderA());
      api.on("POST", "/admin/orders/:x/refund", () => ({
        __status: 403,
        body: { statusCode: 403, message: "Forbidden resource" },
      }));
      await page.goto("/dashboard/orders/ord-a");
      await refundButton(page).click();
      const answer = page.waitForResponse((r) => /\/refund$/.test(r.url()) && r.request().method() === "POST");
      await confirmRefund(page).click();
      expect((await answer).status()).toBe(403);
      const notice = page.getByTestId("refund-outcome");
      await expect(notice).toHaveAttribute("data-tone", "error");
      await expect(notice).toContainText("لم يُرسل طلب الاسترداد");
      await expect(notice).not.toContainText("تم تأكيد الاسترداد:");
      expect(api.sent("POST", /\/refund$/)).toHaveLength(1);
    });
  });

  test("double click on confirm sends one request", async ({ page, api }) => {
    api.on("GET", "/admin/orders/ord-a", orderA());
    api.on("POST", "/admin/orders/:x/refund", { status: "CONFIRMED", refundId: "rf-n", refundedAmount: 950 });
    await page.goto("/dashboard/orders/ord-a");
    await refundButton(page).click();
    const c = confirmRefund(page);
    await c.dblclick().catch(() => undefined);
    await expect(page.getByTestId("refund-outcome")).toBeVisible();
    expect(api.sent("POST", /\/refund$/)).toHaveLength(1);
  });

  test("nothing carries over between two orders: order B shows none of order A's refunds, and a late answer for A does not appear on B", async ({
    page,
    api,
  }) => {
    const a = orderA({
      refunds: [refund({ id: "rf-a", orderId: "ord-a", orderNumber: "RIVE-2001", status: "UNKNOWN" })],
    });
    api.on("GET", "/admin/orders/ord-a", a);
    api.on("GET", "/admin/orders/ord-b", orderB());
    await page.goto("/dashboard/orders/ord-a");
    await expect(page.locator('[data-refund-id="rf-a"]')).toBeVisible();
    // client-side navigation to order B
    await page.evaluate(() => {
      window.history.pushState({}, "", "/dashboard/orders/ord-b");
      window.dispatchEvent(new Event("popstate"));
    });
    await expect(page.getByText("RIVE-2002").first()).toBeVisible();
    await expect(page.locator('[data-refund-id="rf-a"]')).toHaveCount(0);
    await expect(page.getByTestId("order-refund-blocked")).toHaveCount(0);
    await expect(page.getByTestId("refund-outcome")).toHaveCount(0);
    await expect(refundButton(page)).toBeEnabled();
  });

  test("a refund started on A that finishes while B is open is announced as belonging to A and leaves B alone", async ({
    page,
    api,
  }) => {
    api.on("GET", "/admin/orders/ord-a", orderA());
    api.on("GET", "/admin/orders/ord-b", orderB());
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    api.on("POST", "/admin/orders/:x/refund", { status: "CONFIRMED", refundId: "rf-n", refundedAmount: 950 });
    await page.route("**/api/v1/admin/orders/ord-a/refund", async (route) => {
      await gate;
      await route.fallback();
    });
    await page.goto("/dashboard/orders/ord-a");
    await refundButton(page).click();
    await confirmRefund(page).click();
    await page.evaluate(() => {
      window.history.pushState({}, "", "/dashboard/orders/ord-b");
      window.dispatchEvent(new Event("popstate"));
    });
    await expect(page.getByText("RIVE-2002").first()).toBeVisible();
    release();
    await expect.poll(() => api.sent("POST", /\/refund$/).length).toBe(1);
    await expect(page.getByText("RIVE-2002").first()).toBeVisible();
    await expect(page.getByTestId("refund-outcome")).toHaveCount(0); // the notice is a toast about A, not a banner on B
    expect(api.sent("POST", /ord-b\/refund/)).toHaveLength(0);
  });
});

test.describe("layout", () => {
  test("the refunds page is RTL in Arabic and LTR in English", async ({ page, api }) => {
    api.on("GET", "/admin/refunds/summary", summary);
    api.on("GET", "/admin/refunds", listBody(rows));
    await page.goto("/dashboard/refunds?filter=all");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator('[data-refund-id="rf-u"]')).toBeVisible();
  });

  test.describe("phone width 375px", () => {
    test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    test("list and resolve dialog do not scroll sideways", async ({ page, api }) => {
      api.on("GET", "/auth/me", {
        id: "u9",
        email: "x@example.com",
        name: "X",
        role: "ADMIN",
        roleName: "finance",
        permissions: ["refunds.view", "refunds.resolve"],
      });
      api.on("GET", "/admin/refunds/summary", summary);
      api.on(
        "GET",
        "/admin/refunds",
        listBody([
          refund({
            paymobTransactionId: "tx-" + "A".repeat(60),
            failureReason: "a very long failure reason ".repeat(6),
          }),
          ...rows.slice(1),
        ]),
      );
      await page.goto("/dashboard/refunds?filter=all");
      await expect(page.locator('[data-refund-id="rf-1"]')).toBeVisible();
      const overflow = () =>
        page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await overflow()).toBeLessThanOrEqual(1);
      await page.locator('[data-refund-id="rf-1"] button.btn-primary').click();
      await expect(page.getByTestId("refund-resolve-dialog")).toBeVisible();
      expect(await overflow()).toBeLessThanOrEqual(1);
    });
  });
});
