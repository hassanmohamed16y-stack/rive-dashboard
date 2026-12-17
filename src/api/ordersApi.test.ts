import { describe, it, expect, vi, beforeEach } from "vitest";
import { AxiosError } from "axios";
import apiClient from "./apiClient";
import {
  getOrders,
  getOrderById,
  updateOrderStatus,
  markCodCollected,
  refundOrder,
  createRefundIdempotencyKey,
  SecureRandomUnavailableError,
  type SecureRandomSource,
  REFUND_REQUEST_TIMEOUT_MS,
  ALL_ORDER_STATUSES,
  getOrderStatusLabel,
} from "./ordersApi";

vi.mock("./apiClient");

describe("Orders API Logic", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch orders list with pagination", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        items: [
          {
            id: "ord-1",
            orderNumber: "#1001",
            status: "pending",
            totalAmount: 200,
            createdAt: "2026-03-01",
          },
        ],
        meta: { total: 1, page: 1, limit: 5, totalPages: 1 },
      },
    });

    const res = await getOrders({ page: 1, limit: 5 });
    expect(apiClient.get).toHaveBeenCalledWith(
      "/api/v1/admin/orders",
      expect.objectContaining({
        params: expect.objectContaining({ page: 1, limit: 5 }),
      }),
    );
    expect(res.orders).toBeDefined();
    expect(res.orders).toHaveLength(1);
    expect(res.totalCount).toBe(1);
  });

  it("should fetch order by ID", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        order: {
          id: "ord-1001",
          orderNumber: "#1001",
          customer: { name: "Test", email: "test@example.com" },
          status: "pending",
          totalAmount: 300,
        },
      },
    });

    const order = await getOrderById("ord-1001");
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/orders/ord-1001");
    expect(order).toBeDefined();
    expect(order.id).toBe("ord-1001");
  });

  it("should throw error when getOrders or getOrderById fails", async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("Network Error"));
    await expect(getOrders()).rejects.toThrow();

    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("Network Error"));
    await expect(getOrderById("ord-999")).rejects.toThrow();
  });

  it("should support Paymob transaction and order IDs on Order type", () => {
    const orderWithPaymob = {
      id: "ord-paymob-1",
      orderNumber: "#1010",
      customer: { name: "Test User", email: "test@example.com" },
      items: [],
      status: "delivered" as const,
      paymentStatus: "paid" as const,
      paymobTransactionId: "paymob_tx_998877",
      paymobOrderId: "paymob_ord_112233",
      totalAmount: 350,
      currency: "ج.م",
      createdAt: "2026-03-10T10:00:00Z",
      updatedAt: "2026-03-10T10:00:00Z",
      history: [],
    };

    expect(orderWithPaymob.paymobTransactionId).toBe("paymob_tx_998877");
    expect(orderWithPaymob.paymobOrderId).toBe("paymob_ord_112233");
  });

  it("should reject updateOrderStatus on network/server error without mutating locally", async () => {
    vi.mocked(apiClient.patch).mockRejectedValueOnce(new Error("Network Error"));
    await expect(updateOrderStatus("ord-1001", "shipped")).rejects.toThrow("Network Error");
  });

  it("should call PATCH /api/v1/admin/orders/:id/cod-collected for markCodCollected", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      data: {
        order: {
          id: "ord-cod-1",
          orderNumber: "#1005",
          status: "shipped",
          paymentStatus: "paid",
          paymentMethod: "cod",
          totalAmount: 400,
        },
      },
    });

    const res = await markCodCollected("ord-cod-1");

    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/orders/ord-cod-1/cod-collected");
    expect(res.paymentStatus).toBe("paid");
  });

  it("should reject markCodCollected on server error", async () => {
    vi.mocked(apiClient.patch).mockRejectedValueOnce(new Error("Server Error"));
    await expect(markCodCollected("ord-cod-1")).rejects.toThrow("Server Error");
  });

  it("refundOrder: a network error is an ambiguous outcome (never a success, never a silent retry)", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error("Network Error"));
    await expect(refundOrder("ord-1004", 100, "key-network-1")).resolves.toEqual({ kind: "ambiguous" });
    expect(apiClient.post).toHaveBeenCalledTimes(1);
  });

  describe("Flat Order Schema Normalization & Parsing", () => {
    it("normalizes flat backend order with decimal strings and productVariant", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ord-flat-1",
              orderNumber: "ORD-99",
              status: "PROCESSING",
              paymentStatus: "PAID",
              paymentMethod: "ONLINE",
              codFee: "15.50",
              subtotal: "200.00",
              discount: "10.00",
              shippingFee: "30.00",
              totalAmount: "225.50",
              customerName: "سارة أحمد",
              customerEmail: "sara@example.com",
              shippingAddress: "15 شارع المعز",
              shippingCity: "القاهرة",
              shippingCountry: "مصر",
              shippingPhone: "01122334455",
              shippingZipCode: "11511",
              carrier: "aramex",
              trackingNumber: "TRK123456",
              createdAt: "2026-03-01T12:00:00Z",
              updatedAt: "2026-03-01T12:00:00Z",
              items: [
                {
                  id: "item-1",
                  quantity: 2,
                  unitPrice: "100.00",
                  totalPrice: "200.00",
                  productVariant: {
                    sku: "VAR-SKU-1",
                    size: "L",
                    colorHex: "#FF0000",
                    price: "100.00",
                    product: { name: "فستان صيفي", slug: "summer-dress" },
                  },
                },
              ],
            },
          ],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        },
      });

      const res = await getOrders({ page: 1, limit: 10 });
      const norm = res.orders[0];

      expect(norm.status).toBe("processing");
      expect(norm.paymentStatus).toBe("paid");
      expect(norm.totalAmount).toBe(225.5);
      expect(norm.subtotal).toBe(200);
      expect(norm.discount).toBe(10);
      expect(norm.shippingFee).toBe(30);
      expect(norm.codFee).toBe(15.5);
      expect(norm.customerName).toBe("سارة أحمد");
      expect(norm.customerEmail).toBe("sara@example.com");
      expect(norm.customer?.name).toBe("سارة أحمد");
      expect(norm.customer?.email).toBe("sara@example.com");
      expect(norm.items[0].name).toBe("فستان صيفي");
      expect(norm.items[0].sku).toBe("VAR-SKU-1");
      expect(norm.items[0].unitPrice).toBe(100);
      expect(norm.items[0].totalPrice).toBe(200);
    });

    it("safely normalizes missing or undefined fields with default fallback values", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ord-flat-empty",
              orderNumber: "ORD-00",
              status: "PENDING",
              totalAmount: "0.00",
              createdAt: "2026-03-01T12:00:00Z",
              updatedAt: "2026-03-01T12:00:00Z",
              items: [],
            },
          ],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        },
      });

      const res = await getOrders({ page: 1, limit: 10 });
      const norm = res.orders[0];

      expect(norm.customerName).toBe("");
      expect(norm.customerEmail).toBe("");
      expect(norm.customer?.name).toBe("");
      expect(norm.totalAmount).toBe(0);
      expect(norm.subtotal).toBe(0);
      expect(norm.shippingFee).toBe(0);
      expect(norm.items).toEqual([]);
    });
  });

  describe("Order Status and Payment Status Mapping & Normalization", () => {
    it("converts status filter to UPPERCASE when calling backend API", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: { items: [], meta: { total: 0, page: 1, totalPages: 1 } },
      });

      await getOrders({ page: 1, limit: 10, status: "shipped" });

      expect(apiClient.get).toHaveBeenCalledWith(
        "/api/v1/admin/orders",
        expect.objectContaining({
          params: expect.objectContaining({ status: "SHIPPED" }),
        }),
      );
    });

    it("converts paymentStatus filter to UPPERCASE when calling backend API", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: { items: [], meta: { total: 0, page: 1, totalPages: 1 } },
      });

      await getOrders({ page: 1, limit: 10, paymentStatus: "paid" });

      expect(apiClient.get).toHaveBeenCalledWith(
        "/api/v1/admin/orders",
        expect.objectContaining({
          params: expect.objectContaining({ paymentStatus: "PAID" }),
        }),
      );
    });

    it("normalizes uppercase status and paymentStatus from API response to lowercase for UI rendering", async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        data: {
          items: [
            {
              id: "ord-uppercase",
              orderNumber: "#1002",
              status: "CONFIRMED",
              paymentStatus: "PAID",
              totalAmount: 500,
              history: [{ id: "h-1", status: "PENDING", statusLabel: "Pending", timestamp: "2026-03-01" }],
            },
          ],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        },
      });

      const res = await getOrders({ page: 1, limit: 10 });

      expect(res.orders[0].status).toBe("confirmed");
      expect(res.orders[0].paymentStatus).toBe("paid");
      expect(res.orders[0].history[0].status).toBe("pending");
    });

    it("exposes only backend-supported order statuses", () => {
      expect(ALL_ORDER_STATUSES.map((s) => s.value)).toEqual([
        "pending",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
        "refunded",
      ]);
    });

    it("correctly maps all backend order statuses to non-empty Arabic labels via getOrderStatusLabel", () => {
      const backendStatuses = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"];

      const expectedLabels: Record<string, string> = {
        PENDING: "قيد الانتظار",
        CONFIRMED: "مؤكد",
        PROCESSING: "قيد التجهيز",
        SHIPPED: "تم الشحن",
        DELIVERED: "تم التسليم",
        CANCELLED: "ملغي",
        REFUNDED: "مسترجع",
      };

      for (const st of backendStatuses) {
        const label = getOrderStatusLabel(st);
        expect(label).toBeDefined();
        expect(label).not.toBe("");
        expect(label).toBe(expectedLabels[st]);
      }
    });
  });
});

describe("getSelectableOrderStatuses", () => {
  it("offers only the current status plus server-allowed transitions", async () => {
    const { getSelectableOrderStatuses } = await import("./ordersApi");
    expect(getSelectableOrderStatuses("refunded").map((s) => s.value)).toEqual(["refunded"]);
    // without payment details "refunded" is never offered (BL-01, safest)
    expect(getSelectableOrderStatuses("shipped").map((s) => s.value)).toEqual(["shipped", "delivered"]);
    expect(
      getSelectableOrderStatuses("shipped", { paymentMethod: "COD", paymentStatus: "paid" }).map((s) => s.value),
    ).toEqual(["shipped", "delivered", "refunded"]);
    expect(getSelectableOrderStatuses("pending").map((s) => s.value)).toEqual(["pending", "confirmed", "cancelled"]);
  });
});

describe('BL-01: "refunded" in the status list', () => {
  it("is never offered for a card (Paymob) order, paid or not", async () => {
    const { getSelectableOrderStatuses } = await import("./ordersApi");
    for (const status of ["paid", "shipped", "delivered"]) {
      for (const paymentMethod of ["ONLINE", "online", "card"]) {
        const values = getSelectableOrderStatuses(status, { paymentMethod, paymentStatus: "paid" }).map((s) => s.value);
        expect(values).not.toContain("refunded");
      }
    }
  });

  it("is offered for cash on delivery and transfers only after the payment was received", async () => {
    const { getSelectableOrderStatuses } = await import("./ordersApi");
    for (const paymentMethod of ["COD", "INSTAPAY", "VODAFONE_CASH"]) {
      expect(
        getSelectableOrderStatuses("delivered", { paymentMethod, paymentStatus: "paid" }).map((s) => s.value),
      ).toContain("refunded");
      expect(
        getSelectableOrderStatuses("delivered", { paymentMethod, paymentStatus: "pending" }).map((s) => s.value),
      ).not.toContain("refunded");
    }
  });

  it("keeps every other transition unchanged", async () => {
    const { getSelectableOrderStatuses } = await import("./ordersApi");
    expect(
      getSelectableOrderStatuses("paid", { paymentMethod: "ONLINE", paymentStatus: "paid" }).map((s) => s.value),
    ).toEqual(["confirmed", "processing", "shipped"]);
    expect(
      getSelectableOrderStatuses("processing", { paymentMethod: "ONLINE", paymentStatus: "paid" }).map((s) => s.value),
    ).toEqual(["processing", "shipped", "cancelled"]);
  });
});

describe("ADM-01: refundOrder outcome", () => {
  const axiosError = (status: number | undefined, data?: unknown, code?: string) =>
    new AxiosError(
      "Request failed",
      code,
      undefined,
      undefined,
      status === undefined ? undefined : ({ status, data, statusText: "", headers: {}, config: {} } as never),
    );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("a confirmed refund is a success; sends the Idempotency-Key, a timeout, and only the amount", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      status: 200,
      data: {
        success: true,
        orderId: "o1",
        refundId: "rf-1",
        status: "CONFIRMED",
        refundedAmount: 150,
        paymobResponse: { id: 9 },
      },
    });
    await expect(refundOrder("o1", 150, "admin-refund-key-1")).resolves.toMatchObject({
      kind: "confirmed",
      refundId: "rf-1",
      refundedAmount: 150,
    });
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/v1/admin/orders/o1/refund",
      { amount: 150 },
      { headers: { "Idempotency-Key": "admin-refund-key-1" }, timeout: REFUND_REQUEST_TIMEOUT_MS },
    );
  });

  it("missing optional fields (no order, no id, no refundId) do not turn a confirmed refund into an error", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ status: 200, data: { status: "CONFIRMED" } });
    await expect(refundOrder("o1", 150, "k-min-0001")).resolves.toMatchObject({ kind: "confirmed" });
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      status: 200,
      data: { success: true, orderId: "o1", refundedAmount: 150 },
    });
    await expect(refundOrder("o1", 150, "k-legacy-01")).resolves.toMatchObject({ kind: "confirmed" }); // backend before Phase 2C
  });

  it("a replay of a confirmed refund is reported as confirmed (same key, no second Paymob call)", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      status: 200,
      data: { success: true, status: "CONFIRMED", replayed: true, refundedAmount: 150 },
    });
    await expect(refundOrder("o1", 150, "k-replay-01")).resolves.toMatchObject({ kind: "confirmed", replayed: true });
  });

  it.each([
    ["UNKNOWN", "unknown"],
    ["PROCESSING", "in_progress"],
    ["PENDING", "in_progress"],
    ["FAILED", "failed"],
    ["SOMETHING_NEW", "ambiguous"],
  ])("a 2xx with refund status %s is NOT shown as success (%s)", async (status, kind) => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ status: 200, data: { success: true, status } });
    await expect(refundOrder("o1", 150, "k-status-01")).resolves.toMatchObject({ kind });
  });

  it("an unexpected 2xx body is ambiguous, not a success", async () => {
    for (const data of [{}, { success: false }, null, "OK"]) {
      vi.mocked(apiClient.post).mockResolvedValueOnce({ status: 200, data });
      await expect(refundOrder("o1", 150, "k-odd-0001")).resolves.toMatchObject({ kind: "ambiguous" });
    }
  });

  it.each([
    ["REFUND_FAILED", 400, "failed"],
    ["REFUND_OUTCOME_UNKNOWN", 400, "unknown"],
    ["REFUND_OUTCOME_UNKNOWN", 409, "unknown"],
    ["REFUND_IN_PROGRESS", 409, "in_progress"],
    ["REFUND_ALREADY_REFUNDED", 400, "already_refunded"],
    ["REFUND_KEY_REUSED", 409, "key_reused"], // ADM-03: its own outcome, never a silent retry
    ["REFUND_REQUIRES_APPROVED_RETURN", 400, "rejected"], // Phase 4C: refused before Paymob, no money moved
    ["REFUND_REQUIRES_APPROVED_RETURN", 409, "rejected"], // never 'ambiguous', whatever the HTTP status
    ["REFUND_NOT_ALLOWED", 409, "rejected"], // A5: refused before Paymob; the order is not refundable now
    ["REFUND_NOT_ALLOWED", 400, "rejected"],
    ["REFUND_AMOUNT_MISMATCH", 400, "rejected"], // batch 3.2: refused before Paymob, no money moved
    ["REFUND_RETURN_ITEMS_INVALID", 400, "rejected"],
    ["REFUND_EXCEEDS_ORDER_TOTAL", 409, "rejected"], // never 'ambiguous' for a 409 that carries this code
  ])("server code %s (HTTP %s) -> %s", async (code, status, kind) => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(status, { statusCode: status, error: "x", code }));
    await expect(refundOrder("o1", 150, "k-code-0001")).resolves.toMatchObject({ kind, httpStatus: status });
  });

  it("an older backend without codes is still classified by its fixed messages", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      axiosError(400, {
        error: "Could not confirm the refund with Paymob. Check the Paymob dashboard before trying again.",
      }),
    );
    await expect(refundOrder("o1", 150, "k-old-00001")).resolves.toMatchObject({ kind: "unknown" });
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(400, { error: "Failed to process refund with Paymob" }));
    await expect(refundOrder("o1", 150, "k-old-00002")).resolves.toMatchObject({ kind: "failed" });
  });

  it('A5: REFUND_NOT_ALLOWED says nothing moved: a rejection that carries the server message, not "ambiguous"', async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      axiosError(409, {
        statusCode: 409,
        message: "Order changed meanwhile; reload it before refunding",
        code: "REFUND_NOT_ALLOWED",
      }),
    );
    const outcome = await refundOrder("o1", 150, "k-notallowed1");
    expect(outcome).toMatchObject({
      kind: "rejected",
      httpStatus: 409,
      message: "Order changed meanwhile; reload it before refunding",
    });
    expect(outcome.kind).not.toBe("ambiguous");
  });

  it("A5: a 409 or 5xx WITHOUT a known code stays ambiguous (the refund may have started)", async () => {
    for (const status of [409, 500, 502]) {
      vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(status, { message: "something" }));
      await expect(refundOrder("o1", 150, "k-still-ambig")).resolves.toMatchObject({
        kind: "ambiguous",
        httpStatus: status,
      });
    }
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(409, { message: "x", code: "SOME_UNKNOWN_CODE" }));
    await expect(refundOrder("o1", 150, "k-unknown-cd")).resolves.toMatchObject({ kind: "ambiguous" });
  });

  it("a timeout or lost connection is ambiguous and the request is sent exactly once", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(undefined, undefined, "ECONNABORTED"));
    await expect(refundOrder("o1", 150, "k-timeout-1")).resolves.toEqual({ kind: "ambiguous" });
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(undefined, undefined, "ERR_NETWORK"));
    await expect(refundOrder("o1", 150, "k-timeout-2")).resolves.toEqual({ kind: "ambiguous" });
    expect(apiClient.post).toHaveBeenCalledTimes(2);
  });

  it("a server error (5xx) or a 409 without code is ambiguous; validation/permission errors are rejected", async () => {
    for (const status of [500, 502, 503, 504, 409]) {
      vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(status, { error: "boom" }));
      await expect(refundOrder("o1", 150, "k-5xx-00001")).resolves.toMatchObject({ kind: "ambiguous" });
    }
    for (const status of [400, 403, 404]) {
      vi.mocked(apiClient.post).mockRejectedValueOnce(
        axiosError(status, { error: "Only paid orders can be refunded" }),
      );
      await expect(refundOrder("o1", 150, "k-4xx-00001")).resolves.toMatchObject({ kind: "rejected" });
    }
  });

  it("idempotency keys are unique and match the backend format", async () => {
    const a = createRefundIdempotencyKey();
    const b = createRefundIdempotencyKey();
    expect(a).not.toBe(b);
    for (const k of [a, b]) expect(k).toMatch(/^[A-Za-z0-9_.:-]{8,128}$/);
  });

  it("F-01: REFUND_PARTIAL_NOT_SUPPORTED is a clear rejection with a translated message (nothing reached Paymob)", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      axiosError(400, {
        message: "Partial refunds are not supported. Refund the full order amount, or leave the amount out.",
        code: "REFUND_PARTIAL_NOT_SUPPORTED",
      }),
    );
    const out = await refundOrder("o1", 20, "k-partial-0001");
    expect(out).toMatchObject({ kind: "rejected", httpStatus: 400 });
    expect(out.message).not.toContain("REFUND_PARTIAL_NOT_SUPPORTED");
    expect(out.message).not.toContain("Partial refunds are not supported.");
    expect(out.message).toBeTruthy();
  });

  it("uses randomUUID when the browser has it", () => {
    const source = { randomUUID: () => "11111111-2222-4333-8444-555555555555" } as unknown as SecureRandomSource;
    expect(createRefundIdempotencyKey(source)).toBe("admin-refund-11111111-2222-4333-8444-555555555555");
  });

  it("falls back to getRandomValues (a v4 UUID from secure bytes), never Math.random", () => {
    const math = vi.spyOn(Math, "random");
    const source = {
      getRandomValues: (arr: Uint8Array) => {
        arr.fill(0xff);
        return arr;
      },
    } as unknown as SecureRandomSource;
    const key = createRefundIdempotencyKey(source);
    expect(key).toBe("admin-refund-ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(key).toMatch(/^[A-Za-z0-9_.:-]{8,128}$/);
    expect(math).not.toHaveBeenCalled();
    math.mockRestore();
  });

  it("without secure randomness it throws and never makes a weak key", () => {
    const math = vi.spyOn(Math, "random");
    expect(() => createRefundIdempotencyKey(null)).toThrow(SecureRandomUnavailableError);
    expect(() => createRefundIdempotencyKey({} as SecureRandomSource)).toThrow(SecureRandomUnavailableError);
    expect(math).not.toHaveBeenCalled();
    math.mockRestore();
  });
});

describe("RIV-REV-021: parsePaymentsSummary never turns a bad answer into numbers", () => {
  const good = {
    byStatus: {
      PENDING: { count: 1, totalAmount: "10.00" },
      PAID: { count: 2, totalAmount: "20.00" },
      FAILED: { count: 0, totalAmount: "0" },
      REFUNDED: { count: 0, totalAmount: "0" },
    },
    paid: { count: 2, totalAmount: "20.00", withTransactionId: 2, withoutTransactionId: 0 },
    generatedAt: "2026-12-07T00:00:00.000Z",
  };
  it("accepts a complete summary", async () => {
    const { parsePaymentsSummary } = await import("./ordersApi");
    expect(parsePaymentsSummary(good).paid.count).toBe(2);
  });
  it.each([
    ["empty object", {}],
    ["null", null],
    ["a missing status bucket", { ...good, byStatus: { ...good.byStatus, REFUNDED: undefined } }],
    ["a non-numeric count", { ...good, paid: { ...good.paid, count: "x" } }],
    ["a negative count", { ...good, paid: { ...good.paid, count: -1 } }],
  ])("rejects %s", async (_n, bad) => {
    const { parsePaymentsSummary } = await import("./ordersApi");
    expect(() => parsePaymentsSummary(bad)).toThrow(/malformed/);
  });
});
