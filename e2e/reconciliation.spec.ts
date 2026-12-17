import { test, expect } from "./fixtures";

/**
 * Payments reconciliation (POST /payments/reconcile) against the contract-validating MOCK API. The response shapes are the ones in
 * e2e/admin-semantics.contract.json (reconciliation) -- no field is invented. Paymob is never contacted.
 */
const PAGE = "/dashboard/payments";
const base = {
  checkedCount: 12,
  repairedCount: 0,
  manualReviewCount: 0,
  mismatchesCount: 0,
  unlinkedIntentions: 0,
  failedChecks: 0,
  invalidRecords: 0,
  providerRejected: 0,
  deferredChecks: 0,
  mismatches: [],
  unconfirmedRefunds: [],
  refundRecovery: { released: 0, markedUnknown: 0, failed: 0, hasMore: false },
  scan: { pages: 1, scanned: 12, hasMore: false, nextCursor: null, resumed: false, stoppedReason: null },
  phases: { paymob: "ok", refundRecovery: "ok" },
  complete: true,
};

async function run(page: import("@playwright/test").Page) {
  await page.goto(PAGE);
  await expect(page.locator("h1").first()).toBeVisible();
  await page
    .getByRole("button")
    .filter({ hasText: /تسوية مع Paymob|Reconcile with Paymob/i })
    .first()
    .click();
  // the confirmation modal
  await page.getByRole("button", { name: "بدء التسوية" }).click();
  return page.getByTestId("reconciliation-result");
}

test.describe('reconciliation result is never "success" unless it really is', () => {
  test("clean: every field readable, complete, nothing to do", async ({ page, api }) => {
    api.on("POST", "/payments/reconcile", base);
    const result = await run(page);
    await expect(result).toHaveAttribute("data-outcome", "clean");
    await expect(page.getByTestId("count-checkedCount")).toContainText("12");
    expect(api.sent("POST", /^\/payments\/reconcile$/)).toHaveLength(1);
    expect(api.sent("POST", /^\/payments\/reconcile$/)[0].query).toEqual({}); // the dashboard sends no days/audit/cursor
  });

  test("mismatches are listed with a link to the order; the outcome is not clean", async ({ page, api }) => {
    api.on("POST", "/payments/reconcile", {
      ...base,
      mismatchesCount: 1,
      mismatches: [
        {
          orderId: "ord-9",
          orderNumber: "RIV-55",
          dbStatus: "PENDING",
          dbPaymentStatus: "PENDING",
          paymobStatus: "PAID",
          details: "amount differs",
        },
      ],
    });
    const result = await run(page);
    await expect(result).toHaveAttribute("data-outcome", "discrepancies");
    const list = page.getByTestId("reconciliation-mismatch-list");
    await expect(list).toContainText("RIV-55");
    await expect(list.getByRole("link").first()).toHaveAttribute("href", /\/dashboard\/orders\/ord-9$/);
  });

  test("a stalled refund left UNKNOWN by recovery needs a person and links to the refunds list", async ({
    page,
    api,
  }) => {
    api.on("POST", "/payments/reconcile", {
      ...base,
      refundRecovery: { released: 0, markedUnknown: 1, failed: 0, hasMore: false },
      unconfirmedRefunds: [
        {
          orderId: "ord-9",
          orderNumber: "RIV-55",
          lastEntry: "refund.unknown",
          at: "2026-11-15T10:00:00.000Z",
          refundId: "rf-1",
          status: "UNKNOWN",
        },
      ],
    });
    const result = await run(page);
    await expect(result).toHaveAttribute("data-outcome", "manual_review");
    await expect(page.getByTestId("reconciliation-unconfirmed")).toContainText("RIV-55");
    await expect(page.getByTestId("reconciliation-open-refunds")).toHaveAttribute(
      "href",
      /\/dashboard\/refunds\?filter=needs_review/,
    );
  });

  for (const [name, patch] of [
    [
      "more candidates remain (scan.hasMore, time budget)",
      { complete: false, scan: { ...base.scan, hasMore: true, nextCursor: "c1", stoppedReason: "time_budget" } },
    ],
    ["checks were deferred (provider rate limit)", { complete: false, deferredChecks: 3 }],
    ["invalid records were skipped", { complete: false, invalidRecords: 2 }],
    ["checks failed", { failedChecks: 2 }],
    ["Paymob phase did not finish", { complete: false, phases: { paymob: "failed", refundRecovery: "ok" } }],
    [
      "refund recovery has more to do",
      { complete: false, refundRecovery: { released: 0, markedUnknown: 0, failed: 0, hasMore: true } },
    ],
  ] as const) {
    test(`incomplete, not clean: ${name}`, async ({ page, api }) => {
      api.on("POST", "/payments/reconcile", { ...base, ...patch });
      const result = await run(page);
      await expect(result).toHaveAttribute("data-outcome", "incomplete");
    });
  }

  test("an unreadable answer is reported as such, never as clean", async ({ page, api }) => {
    const { checkedCount: _c, ...rest } = base;
    void _c;
    api.on("POST", "/payments/reconcile", rest);
    const result = await run(page);
    await expect(result).toHaveAttribute("data-outcome", "incomplete");
    await expect(page.getByTestId("reconciliation-unreadable")).toContainText("checkedCount");
  });
});

test.describe("errors", () => {
  test("409 RECONCILE_ALREADY_RUNNING: said plainly, nothing is shown as done", async ({ page, api }) => {
    api.on("POST", "/payments/reconcile", () => ({
      __status: 409,
      body: { statusCode: 409, code: "RECONCILE_ALREADY_RUNNING", message: "already running" },
    }));
    await run(page);
    // an error is shown as outcome "failed" (a red box), never as clean / discrepancies / manual_review
    await expect(page.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "failed");
    await expect(page.getByTestId("reconciliation-result")).toContainText("توجد تسوية قيد التشغيل");
  });

  test("502 with partial details: the refund half is shown, the Paymob half is marked failed", async ({
    page,
    api,
  }) => {
    api.on("POST", "/payments/reconcile", () => ({
      __status: 502,
      body: {
        statusCode: 502,
        code: "PAYMOB_AUTH_FAILED",
        message: "Paymob reconciliation failed",
        phases: { paymob: "failed", refundRecovery: "ok" },
        complete: false,
        refundRecovery: { released: 1, markedUnknown: 0, failed: 0, hasMore: false },
        unconfirmedRefunds: [],
      },
    }));
    await run(page);
    const partial = page.getByTestId("reconciliation-partial");
    await expect(partial).toBeVisible();
    await expect(partial).toHaveAttribute("data-paymob", "failed");
    await expect(partial).toHaveAttribute("data-recovery", "ok");
    await expect(page.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "failed");
  });

  test("503 RECONCILE_LOCK_UNAVAILABLE without partial details: an error shown as failed, no partial block", async ({
    page,
    api,
  }) => {
    api.on("POST", "/payments/reconcile", () => ({
      __status: 503,
      body: { statusCode: 503, code: "RECONCILE_LOCK_UNAVAILABLE", message: "lock unavailable" },
    }));
    await run(page);
    await expect(page.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "failed");
    await expect(page.getByTestId("reconciliation-result")).toContainText("lock unavailable");
    await expect(page.getByTestId("reconciliation-partial")).toHaveCount(0);
  });

  test("the button cannot start two runs at once", async ({ page, api }) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    api.on("POST", "/payments/reconcile", base);
    await page.route("**/api/v1/payments/reconcile", async (route) => {
      await gate;
      await route.fallback();
    });
    await page.goto(PAGE);
    await page
      .getByRole("button")
      .filter({ hasText: /تسوية مع Paymob|Reconcile with Paymob/i })
      .first()
      .click();
    const confirm = page.getByRole("button", { name: "بدء التسوية" });
    await confirm.click();
    await confirm.click({ force: true, timeout: 1000 }).catch(() => undefined);
    release();
    await expect(page.getByTestId("reconciliation-result")).toBeVisible();
    expect(api.sent("POST", /^\/payments\/reconcile$/)).toHaveLength(1);
  });
});

test.describe("permission (POST /payments/reconcile needs orders.refund; the backend decides)", () => {
  test("without orders.refund the button is disabled and no request can be made", async ({ page, api }) => {
    api.on("GET", "/auth/me", {
      id: "u7",
      email: "r@example.com",
      name: "R",
      role: "ADMIN",
      roleName: "custom",
      permissions: ["orders.view", "payments.view"],
    });
    await page.goto(PAGE);
    const btn = page.getByTestId("reconcile-button");
    await expect(btn).toBeVisible();
    await expect(btn).toBeDisabled();
    await btn.click({ force: true }).catch(() => undefined);
    expect(api.sent("POST", /^\/payments\/reconcile$/)).toHaveLength(0);
  });

  test("with orders.refund it is enabled", async ({ page, api }) => {
    api.on("GET", "/auth/me", {
      id: "u7",
      email: "r@example.com",
      name: "R",
      role: "ADMIN",
      roleName: "custom",
      permissions: ["orders.view", "payments.view", "orders.refund"],
    });
    api.on("POST", "/payments/reconcile", base);
    await page.goto(PAGE);
    await expect(page.getByTestId("reconcile-button")).toBeEnabled();
  });

  test("a 403 from the backend is shown as a failure, never as a result", async ({ page, api }) => {
    api.on("POST", "/payments/reconcile", () => ({
      __status: 403,
      body: { statusCode: 403, message: "Forbidden resource" },
    }));
    await run(page);
    await expect(page.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "failed");
    expect(api.sent("POST", /^\/payments\/reconcile$/)).toHaveLength(1);
  });
});

test.describe("layout", () => {
  test("Arabic is RTL, English is LTR; the result is readable in both", async ({ page, api }) => {
    api.on("POST", "/payments/reconcile", base);
    await run(page);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.evaluate(() => localStorage.setItem("i18nextLng", "en"));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("h1").first()).toBeVisible();
  });

  test.describe("phone width 375px", () => {
    test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    test("the result with mismatches does not scroll sideways", async ({ page, api }) => {
      api.on("POST", "/payments/reconcile", {
        ...base,
        mismatchesCount: 1,
        mismatches: [
          {
            orderId: "ord-9",
            orderNumber: "RIV-55-A-VERY-LONG-ORDER-NUMBER-0000000000",
            dbStatus: "PENDING",
            dbPaymentStatus: "PENDING",
            paymobStatus: "PAID",
            details: "amount differs ".repeat(8),
          },
        ],
      });
      await page.goto(PAGE);
      await page
        .getByRole("button")
        .filter({ hasText: /تسوية مع Paymob|Reconcile with Paymob/i })
        .first()
        .click();
      await page.getByRole("button", { name: "بدء التسوية" }).click();
      await expect(page.getByTestId("reconciliation-result")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    });
  });
});
