/**
 * F-03 / F-09 / F-10 on the dashboard: a scan that stopped early, unusable records, recovery batches that did not finish, and "a
 * reconciliation is already running" are all said plainly, and none of them is ever shown as a clean result. No network.
 */
import { describe, it, expect, vi } from "vitest";
import { AxiosError } from "axios";
import apiClient from "./apiClient";
import { parseReconciliationResult, reconcilePayments, ReconciliationRequestError } from "./paymentsApi";

vi.mock("./apiClient");

const okBody = (over: Record<string, unknown> = {}) => ({
  checkedCount: 3,
  repairedCount: 0,
  manualReviewCount: 0,
  mismatchesCount: 0,
  unlinkedIntentions: 0,
  failedChecks: 0,
  invalidRecords: 0,
  mismatches: [],
  scan: { pages: 1, scanned: 3, hasMore: false, nextCursor: null, resumed: false },
  refundRecovery: { released: 0, markedUnknown: 0, failed: 0, hasMore: false },
  unconfirmedRefunds: [],
  phases: { paymob: "ok", refundRecovery: "ok" },
  complete: true,
  ...over,
});

describe("reconcile result: scan progress and recovery batches (F-03, F-10)", () => {
  it("S-01 a complete scan is clean and carries its scan summary", () => {
    const r = parseReconciliationResult(okBody());
    expect(r.outcome).toBe("clean");
    expect(r.scan).toEqual({ scanned: 3, hasMore: false, resumed: false, stoppedReason: null });
  });

  it("S-02 hasMore is never clean, even if every other field looks perfect", () => {
    const r = parseReconciliationResult(
      okBody({ scan: { pages: 5, scanned: 1000, hasMore: true, nextCursor: "abc", resumed: false } }),
    );
    expect(r.outcome).toBe("incomplete");
    expect(r.scan?.hasMore).toBe(true);
  });

  it("S-03 hasMore is incomplete even from a server that does not send `complete`", () => {
    const body = okBody({ scan: { scanned: 10, hasMore: true, resumed: false } });
    delete (body as Record<string, unknown>).complete;
    expect(parseReconciliationResult(body).outcome).toBe("incomplete");
  });

  it("S-04 unusable stored transaction ids are never clean", () => {
    const r = parseReconciliationResult(okBody({ invalidRecords: 2 }));
    expect(r.outcome).toBe("incomplete");
    expect(r.invalidRecords).toBe(2);
  });

  it("S-05 stalled refunds left over or failed to move are never clean, and the counts are read", () => {
    const more = parseReconciliationResult(
      okBody({ refundRecovery: { released: 5, markedUnknown: 0, failed: 0, hasMore: true } }),
    );
    expect(more.outcome).toBe("incomplete");
    expect(more.refundRecovery).toEqual({ released: 5, markedUnknown: 0, failed: 0, hasMore: true });
    const failed = parseReconciliationResult(
      okBody({ refundRecovery: { released: 0, markedUnknown: 0, failed: 2, hasMore: false } }),
    );
    expect(failed.outcome).toBe("incomplete");
  });

  it("S-06 an older server (no scan, no invalidRecords, two-field recovery) still reads exactly as before", () => {
    const r = parseReconciliationResult({
      checkedCount: 1,
      repairedCount: 0,
      manualReviewCount: 0,
      mismatchesCount: 0,
      unlinkedIntentions: 0,
      failedChecks: 0,
      mismatches: [],
      refundRecovery: { released: 0, markedUnknown: 0 },
      unconfirmedRefunds: [],
    });
    expect(r.outcome).toBe("clean");
    expect(r.scan).toBeUndefined();
    expect(r.refundRecovery).toEqual({ released: 0, markedUnknown: 0 });
  });

  it("S-07 a malformed scan block is ignored, not trusted and not invented", () => {
    for (const scan of [null, "x", {}, { hasMore: "yes" }, []]) {
      expect(parseReconciliationResult(okBody({ scan })).scan).toBeUndefined();
    }
  });
});

describe("reconcile request: another reconciliation is running (F-09)", () => {
  const failure = (status: number, data: unknown) =>
    new AxiosError("x", "ERR_BAD_RESPONSE", undefined, undefined, {
      status,
      data,
      statusText: "",
      headers: {},
      config: {},
    } as never);

  it("S-08 409 RECONCILE_ALREADY_RUNNING becomes the plain Arabic message, is a failure (never a report) and carries its status", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      failure(409, {
        statusCode: 409,
        code: "RECONCILE_ALREADY_RUNNING",
        message: "A reconciliation is already running. Try again in a minute.",
      }),
    );
    const err = (await reconcilePayments().then(
      () => null,
      (e) => e,
    )) as ReconciliationRequestError;
    expect(err).toBeInstanceOf(ReconciliationRequestError);
    expect(err.httpStatus).toBe(409);
    expect(err.message).toContain("قيد التشغيل");
    expect(err.message).not.toMatch(/reconciliation is already/i);
    expect(err.partial).toBeNull();
  });

  it("S-09 any other 409 keeps the server message", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      failure(409, { statusCode: 409, code: "SOMETHING_ELSE", message: "other conflict" }),
    );
    const err = (await reconcilePayments().then(
      () => null,
      (e) => e,
    )) as ReconciliationRequestError;
    expect(err.message).not.toContain("قيد التشغيل");
  });
});

describe("reconcile result: deferred checks, provider-rejected records, stop reasons (campaign 2)", () => {
  it("N-01 deferred (unverified) lookups are never clean, even when the server says nothing else is wrong", () => {
    const r = parseReconciliationResult(okBody({ deferredChecks: 2, failedChecks: 0 }));
    expect(r.outcome).toBe("incomplete");
    expect(r.deferredChecks).toBe(2);
  });

  it("N-02 provider-rejected records are a manual-review case (not an outage, not clean)", () => {
    const r = parseReconciliationResult(okBody({ providerRejected: 3, manualReviewCount: 3, deferredChecks: 0 }));
    expect(r.outcome).toBe("manual_review");
    expect(r.providerRejected).toBe(3);
  });

  it("N-03 the stop reason is read; an unknown reason is ignored, never trusted", () => {
    for (const reason of ["page_limit", "time_budget", "rate_limited"] as const) {
      expect(
        parseReconciliationResult(
          okBody({ scan: { scanned: 5, hasMore: true, resumed: false, stoppedReason: reason } }),
        ).scan?.stoppedReason,
      ).toBe(reason);
    }
    expect(
      parseReconciliationResult(
        okBody({ scan: { scanned: 5, hasMore: true, resumed: false, stoppedReason: "because" } }),
      ).scan?.stoppedReason,
    ).toBeNull();
  });

  it("N-04 backend and dashboard agree: invalidRecords > 0 or deferredChecks > 0 means complete:false on the server and incomplete here", () => {
    for (const over of [{ invalidRecords: 1 }, { deferredChecks: 1 }]) {
      const r = parseReconciliationResult(okBody({ ...over, complete: false }));
      expect(r.outcome).toBe("incomplete");
      expect(r.complete).toBe(false);
    }
  });
});
