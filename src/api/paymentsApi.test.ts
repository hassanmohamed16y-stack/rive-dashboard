/**
 * ADM-02: the reconcile result is read exactly as the backend sends it
 * (PaymobService.reconcilePayments) and is never reported clean unless every field was read and
 * nothing needs attention. apiClient is mocked; no network.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AxiosError } from "axios";
import apiClient from "./apiClient";
import {
  orderDetailPath,
  parseReconciliationResult,
  reconcilePayments,
  ReconciliationRequestError,
} from "./paymentsApi";

vi.mock("./apiClient");

/** A response with the exact shape and field names of the backend (eead813). */
const clean = () => ({
  checkedCount: 12,
  repairedCount: 0,
  manualReviewCount: 0,
  mismatchesCount: 0,
  unlinkedIntentions: 0,
  failedChecks: 0,
  mismatches: [] as unknown[],
  refundRecovery: { released: 0, markedUnknown: 0 } as unknown,
  unconfirmedRefunds: [] as unknown[] | null,
});

const mismatch = {
  orderId: "cm0order123",
  orderNumber: "RIV-1001",
  dbStatus: "PENDING",
  dbPaymentStatus: "PENDING",
  paymobStatus: "PAID",
  paymobTransactionId: "987654",
  details: "Order RIV-1001 Paymob amount 15000 piasters does not match 14000",
};

describe("ADM-02 parseReconciliationResult", () => {
  it("a clean response is clean, with every count read", () => {
    const r = parseReconciliationResult(clean());
    expect(r.outcome).toBe("clean");
    expect(r.unreadable).toEqual([]);
    expect(r.counts).toEqual({
      checkedCount: 12,
      repairedCount: 0,
      manualReviewCount: 0,
      mismatchesCount: 0,
      unlinkedIntentions: 0,
      failedChecks: 0,
    });
    expect(r.refundRecovery).toEqual({ released: 0, markedUnknown: 0 });
    expect(r.unconfirmedRefunds).toEqual([]);
  });

  it("mismatches needing manual review are manual_review, with their details", () => {
    const r = parseReconciliationResult({
      ...clean(),
      mismatchesCount: 1,
      manualReviewCount: 1,
      mismatches: [mismatch],
    });
    expect(r.outcome).toBe("manual_review");
    expect(r.mismatches).toEqual([mismatch]);
  });

  it("mismatches that were repaired are discrepancies, not clean", () => {
    const r = parseReconciliationResult({ ...clean(), repairedCount: 2, mismatchesCount: 0 });
    expect(r.outcome).toBe("discrepancies");
    const listed = parseReconciliationResult({ ...clean(), mismatches: [mismatch] });
    expect(listed.outcome).toBe("discrepancies");
  });

  it("unlinked payment sessions are discrepancies", () => {
    expect(parseReconciliationResult({ ...clean(), unlinkedIntentions: 3 }).outcome).toBe("discrepancies");
  });

  it("failed checks make the result incomplete", () => {
    const r = parseReconciliationResult({ ...clean(), failedChecks: 1 });
    expect(r.outcome).toBe("incomplete");
    expect(r.counts.failedChecks).toBe(1);
  });

  it("unconfirmed refunds require manual review", () => {
    const r = parseReconciliationResult({
      ...clean(),
      unconfirmedRefunds: [
        {
          orderId: "cm0order9",
          orderNumber: "RIV-9",
          lastEntry: "payment.refund_unconfirmed",
          at: "2026-11-07T10:00:00.000Z",
          refundId: "rf1",
          status: "UNKNOWN",
        },
      ],
    });
    expect(r.outcome).toBe("manual_review");
    expect(r.unconfirmedRefunds?.[0]).toMatchObject({ orderNumber: "RIV-9", status: "UNKNOWN", refundId: "rf1" });
  });

  it("a refund recovery that marked refunds UNKNOWN requires manual review; one that only released is a discrepancy", () => {
    expect(parseReconciliationResult({ ...clean(), refundRecovery: { released: 0, markedUnknown: 1 } }).outcome).toBe(
      "manual_review",
    );
    expect(parseReconciliationResult({ ...clean(), refundRecovery: { released: 2, markedUnknown: 0 } }).outcome).toBe(
      "discrepancies",
    );
  });

  it('null result lists (server could not read them) are unreadable, never "none"', () => {
    const r = parseReconciliationResult({ ...clean(), unconfirmedRefunds: null, refundRecovery: null });
    expect(r.outcome).toBe("incomplete");
    expect(r.unconfirmedRefunds).toBeNull();
    expect(r.refundRecovery).toBeNull();
    expect(r.unreadable).toEqual(expect.arrayContaining(["unconfirmedRefunds", "refundRecovery"]));
  });

  it("missing fields are not read as zero", () => {
    const { mismatches: _m, checkedCount: _c, ...partial } = clean();
    void _m;
    void _c;
    const r = parseReconciliationResult(partial);
    expect(r.outcome).toBe("incomplete");
    expect(r.counts.checkedCount).toBeNull();
    expect(r.mismatches).toBeNull();
    expect(r.unreadable).toEqual(expect.arrayContaining(["checkedCount", "mismatches"]));
  });

  it("malformed values are unreadable: strings, negatives, fractions, wrong types, bad list items", () => {
    const r = parseReconciliationResult({
      ...clean(),
      checkedCount: "12",
      repairedCount: -1,
      failedChecks: 1.5,
      mismatches: [mismatch, "oops", { details: "no order reference" }],
      refundRecovery: { released: "0", markedUnknown: 0 },
    });
    expect(r.outcome).toBe("incomplete");
    expect(r.counts).toMatchObject({ checkedCount: null, repairedCount: null, failedChecks: null });
    expect(r.mismatches).toEqual([mismatch]); // the valid one is still shown
    expect(r.unreadable).toEqual(
      expect.arrayContaining([
        "checkedCount",
        "repairedCount",
        "failedChecks",
        "mismatches[1]",
        "mismatches[2]",
        "refundRecovery",
      ]),
    );
  });

  it("a non-object response (or the old field names) is incomplete, never clean", () => {
    for (const raw of [null, undefined, "OK", [], { message: "done", matchedCount: 3, unmatchedCount: 0 }]) {
      const r = parseReconciliationResult(raw);
      expect(r.outcome).toBe("incomplete");
      expect(r.unreadable.length).toBeGreaterThan(0);
    }
  });
});

describe("ADM-02 reconcilePayments request", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("posts to the backend route and returns the checked report", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      status: 200,
      data: { ...clean(), manualReviewCount: 1, mismatchesCount: 1, mismatches: [mismatch] },
    });
    const report = await reconcilePayments();
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/payments/reconcile");
    expect(report.outcome).toBe("manual_review");
  });

  it("a failed request throws a ReconciliationRequestError with the HTTP status (no report)", async () => {
    const error = new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, undefined, {
      status: 502,
      data: { statusCode: 502, error: "Paymob reconciliation failed: 3 out of 4 provider calls failed" },
      statusText: "",
      headers: {},
      config: {},
    } as never);
    vi.mocked(apiClient.post).mockRejectedValueOnce(error);
    const attempt = reconcilePayments();
    await expect(attempt).rejects.toBeInstanceOf(ReconciliationRequestError);
    vi.mocked(apiClient.post).mockRejectedValueOnce(error);
    await expect(reconcilePayments()).rejects.toMatchObject({ httpStatus: 502 });
  });

  it('a network failure throws too (never an empty "clean" result)', async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    await expect(reconcilePayments()).rejects.toBeInstanceOf(ReconciliationRequestError);
  });
});

describe("ADM-02 orderDetailPath", () => {
  it("links only valid order ids", () => {
    expect(orderDetailPath("cm0order123")).toBe("/dashboard/orders/cm0order123");
    for (const bad of ["", "../settings", "a/b", "javascript:alert(1)", "x".repeat(129), undefined, null]) {
      expect(orderDetailPath(bad as string)).toBeNull();
    }
  });
});
