/**
 * The reconcile answer after backend 4ca2d99: success bodies carry `phases` and `complete`, and a failed Paymob
 * half (502 / 503) still carries the result of the refund recovery that ran on its own. The dashboard reads those
 * fields defensively, never turns an HTTP error into a success, and keeps old servers working. No network.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AxiosError } from "axios";
import apiClient from "./apiClient";
import {
  parsePartialReconciliation,
  parseReconciliationResult,
  reconcilePayments,
  reconciliationMayHaveChangedRefunds,
  ReconciliationRequestError,
} from "./paymentsApi";

vi.mock("./apiClient");

const okBody = (over: Record<string, unknown> = {}) => ({
  checkedCount: 3,
  repairedCount: 0,
  manualReviewCount: 0,
  mismatchesCount: 0,
  unlinkedIntentions: 0,
  failedChecks: 0,
  mismatches: [],
  refundRecovery: { released: 0, markedUnknown: 0 },
  unconfirmedRefunds: [],
  ...over,
});
const unknownRefund = {
  orderId: "o1",
  orderNumber: "RIV-1",
  lastEntry: "payment.refund_unconfirmed",
  at: "2026-11-15T10:00:00Z",
  refundId: "rf1",
  status: "UNKNOWN",
};

const failure = (status: number, data: unknown, message = "x") =>
  new AxiosError(message, "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
    data,
    statusText: "",
    headers: {},
    config: {},
  } as never);
const failWith = async (status: number, data: unknown): Promise<ReconciliationRequestError> => {
  vi.mocked(apiClient.post).mockRejectedValueOnce(failure(status, data));
  const err = await reconcilePayments().then(
    () => null,
    (e) => e,
  );
  expect(err).toBeInstanceOf(ReconciliationRequestError);
  return err as ReconciliationRequestError;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("success answers", () => {
  it("1. the old shape (no phases, no complete) is read as before: clean, nothing invented", () => {
    const report = parseReconciliationResult(okBody());
    expect(report.outcome).toBe("clean");
    expect(report.phases).toBeUndefined();
    expect(report.complete).toBeUndefined();
  });

  it("2. the new shape with complete: true is clean and keeps what the server said", () => {
    const report = parseReconciliationResult(
      okBody({ phases: { paymob: "ok", refundRecovery: "ok" }, complete: true }),
    );
    expect(report.outcome).toBe("clean");
    expect(report.complete).toBe(true);
    expect(report.phases).toEqual({ paymob: "ok", refundRecovery: "ok" });
  });

  it("8. complete: false is never shown as a complete success", () => {
    const report = parseReconciliationResult(
      okBody({ phases: { paymob: "ok", refundRecovery: "failed" }, complete: false, refundRecovery: null }),
    );
    expect(report.outcome).toBe("incomplete");
    expect(report.outcome).not.toBe("clean");
    // even if every count looks fine
    expect(parseReconciliationResult(okBody({ complete: false })).outcome).toBe("incomplete");
  });

  it('a success body whose Paymob phase is not "ok" is not clean either', () => {
    expect(parseReconciliationResult(okBody({ phases: { paymob: "failed", refundRecovery: "ok" } })).outcome).toBe(
      "incomplete",
    );
  });

  it("a recovery that moved refunds keeps its existing meaning: released -> discrepancies, markedUnknown -> manual review", () => {
    expect(parseReconciliationResult(okBody({ refundRecovery: { released: 2, markedUnknown: 0 } })).outcome).toBe(
      "discrepancies",
    );
    expect(parseReconciliationResult(okBody({ refundRecovery: { released: 0, markedUnknown: 1 } })).outcome).toBe(
      "manual_review",
    );
  });

  it("garbage in phases / complete is ignored, not trusted", () => {
    const report = parseReconciliationResult(okBody({ phases: "ok", complete: "yes" }));
    expect(report.outcome).toBe("clean");
    expect(report.complete).toBeUndefined();
    expect(report.phases).toBeUndefined();
  });
});

describe("502 / 503 answers", () => {
  it("3. 503, Paymob not configured, refund recovery succeeded: still an error, with the recovery result apart", async () => {
    const err = await failWith(503, {
      statusCode: 503,
      message: "Paymob API key is not configured",
      phases: { paymob: "not_configured", refundRecovery: "ok" },
      complete: false,
      refundRecovery: { released: 1, markedUnknown: 2 },
      unconfirmedRefunds: [unknownRefund],
    });
    expect(err.httpStatus).toBe(503);
    expect(err.message).toBe("Paymob API key is not configured");
    expect(err.partial).toMatchObject({
      httpStatus: 503,
      complete: false,
      recoveryState: "ok",
      phases: { paymob: "not_configured", refundRecovery: "ok" },
      refundRecovery: { released: 1, markedUnknown: 2 },
    });
    expect(err.partial?.unconfirmedRefunds).toHaveLength(1);
  });

  it("4. 502, Paymob failed, refund recovery succeeded", async () => {
    const err = await failWith(502, {
      message: "Paymob reconciliation failed: 3 out of 3 provider calls failed",
      phases: { paymob: "failed", refundRecovery: "ok" },
      complete: false,
      refundRecovery: { released: 0, markedUnknown: 0 },
      unconfirmedRefunds: [],
    });
    expect(err.httpStatus).toBe(502);
    expect(err.message).toMatch(/provider calls failed/);
    expect(err.partial).toMatchObject({
      recoveryState: "ok",
      phases: { paymob: "failed" },
      refundRecovery: { released: 0, markedUnknown: 0 },
    });
    expect(err.partial?.unconfirmedRefunds).toEqual([]);
  });

  it("5. markedUnknown > 0 is read as it is (PROCESSING -> UNKNOWN, needs a person), and the refund screen should reload", async () => {
    const err = await failWith(502, {
      message: "m",
      phases: { paymob: "failed", refundRecovery: "ok" },
      refundRecovery: { released: 0, markedUnknown: 4 },
      unconfirmedRefunds: [unknownRefund],
    });
    expect(err.partial?.refundRecovery).toEqual({ released: 0, markedUnknown: 4 });
    expect(reconciliationMayHaveChangedRefunds({ error: err })).toBe(true);
  });

  it("6. released > 0 is read as it is (PENDING -> FAILED, never sent), and the refund screen should reload", async () => {
    const err = await failWith(503, {
      message: "m",
      phases: { paymob: "not_configured", refundRecovery: "ok" },
      refundRecovery: { released: 3, markedUnknown: 0 },
      unconfirmedRefunds: [],
    });
    expect(err.partial?.refundRecovery).toEqual({ released: 3, markedUnknown: 0 });
    expect(reconciliationMayHaveChangedRefunds({ error: err })).toBe(true);
  });

  it('7. refundRecovery: null with phases.refundRecovery "failed" is a FAILED recovery, never "nothing stalled"', async () => {
    const err = await failWith(502, {
      message: "m",
      phases: { paymob: "failed", refundRecovery: "failed" },
      complete: false,
      refundRecovery: null,
      unconfirmedRefunds: null,
    });
    expect(err.partial).toMatchObject({ recoveryState: "failed", refundRecovery: null, unconfirmedRefunds: null });
    expect(reconciliationMayHaveChangedRefunds({ error: err })).toBe(true); // it may have changed something before failing
  });

  it("a recovery that moved nothing does not ask for a reload", async () => {
    const err = await failWith(502, {
      message: "m",
      phases: { paymob: "failed", refundRecovery: "ok" },
      refundRecovery: { released: 0, markedUnknown: 0 },
      unconfirmedRefunds: [],
    });
    expect(reconciliationMayHaveChangedRefunds({ error: err })).toBe(false);
  });

  it("9. an old 502 / 503 body (only the message) keeps the plain error, no partial", async () => {
    for (const status of [502, 503]) {
      const err = await failWith(status, {
        statusCode: status,
        message: "Paymob API key is not configured",
        error: "Service Unavailable",
      });
      expect(err.partial).toBeNull();
      expect(err.httpStatus).toBe(status);
      expect(err.message).toBe("Paymob API key is not configured");
    }
  });

  it.each([
    ["empty string", ""],
    ["undefined", undefined],
    ["null", null],
    ["invalid JSON text", '{"phases": '],
    ["an HTML error page", "<html><body>Bad gateway</body></html>"],
    ["an array", [1, 2]],
    ["a number", 502],
  ])("10. %s as the body: no crash, a plain error, no partial", async (_label, data) => {
    const err = await failWith(502, data);
    expect(err.partial).toBeNull();
    expect(err.httpStatus).toBe(502);
    expect(err.message.length).toBeGreaterThan(0);
  });

  it('a body with phases but no readable recovery says "unavailable", not zero', async () => {
    const err = await failWith(503, { message: "m", phases: { paymob: "not_configured", refundRecovery: "ok" } });
    expect(err.partial).toMatchObject({ recoveryState: "unavailable", refundRecovery: null });
  });

  it("an unreadable recovery object is unavailable, and invalid counts are never accepted", () => {
    for (const bad of [
      { released: -1, markedUnknown: 0 },
      { released: 1.5, markedUnknown: 0 },
      { released: "1", markedUnknown: 0 },
      { released: 1 },
      "x",
      [],
    ]) {
      const partial = parsePartialReconciliation(
        { phases: { paymob: "failed", refundRecovery: "ok" }, refundRecovery: bad },
        502,
      );
      expect(partial?.recoveryState).toBe("unavailable");
      expect(partial?.refundRecovery).toBeNull();
    }
  });

  it("a recovery the server calls failed is failed even if it also sent counts", () => {
    const partial = parsePartialReconciliation(
      { phases: { paymob: "failed", refundRecovery: "failed" }, refundRecovery: { released: 1, markedUnknown: 1 } },
      502,
    );
    expect(partial?.recoveryState).toBe("failed");
    expect(partial?.refundRecovery).toBeNull();
  });

  it('unknown phase values become "unknown" and are never read as ok', () => {
    const partial = parsePartialReconciliation(
      { phases: { paymob: "weird", refundRecovery: 7 }, refundRecovery: null },
      503,
    );
    expect(partial?.phases).toEqual({ paymob: "unknown", refundRecovery: "unknown" });
  });

  it("only 502 / 503 bodies are read for details; any other error status keeps the plain error", async () => {
    for (const status of [400, 401, 403, 404, 500]) {
      const err = await failWith(status, {
        message: "m",
        phases: { paymob: "failed", refundRecovery: "ok" },
        refundRecovery: { released: 1, markedUnknown: 1 },
      });
      expect(err.partial).toBeNull();
    }
  });

  it("a request that never got an answer is a plain error and changes nothing", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    const err = await reconcilePayments().then(
      () => null,
      (e) => e as ReconciliationRequestError,
    );
    expect(err).toBeInstanceOf(ReconciliationRequestError);
    expect(err?.httpStatus).toBeUndefined();
    expect(err?.partial).toBeNull();
    expect(reconciliationMayHaveChangedRefunds({ error: err })).toBe(false);
  });

  it("a 502 / 503 never resolves as a report", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      failure(503, {
        message: "m",
        phases: { paymob: "not_configured", refundRecovery: "ok" },
        complete: true,
        refundRecovery: { released: 0, markedUnknown: 0 },
        unconfirmedRefunds: [],
      }),
    );
    await expect(reconcilePayments()).rejects.toBeInstanceOf(ReconciliationRequestError);
  });
});

describe("when the refunds badge should reload", () => {
  it("a success that moved refunds, or whose recovery result is missing, reloads; a clean zero does not", () => {
    const report = (over: Record<string, unknown>) => parseReconciliationResult(okBody(over));
    expect(
      reconciliationMayHaveChangedRefunds({ report: report({ refundRecovery: { released: 1, markedUnknown: 0 } }) }),
    ).toBe(true);
    expect(
      reconciliationMayHaveChangedRefunds({ report: report({ refundRecovery: { released: 0, markedUnknown: 2 } }) }),
    ).toBe(true);
    expect(reconciliationMayHaveChangedRefunds({ report: report({ refundRecovery: null }) })).toBe(true);
    expect(reconciliationMayHaveChangedRefunds({ report: report({}) })).toBe(false);
  });

  it("a refused request (4xx) never reloads", () => {
    for (const status of [400, 401, 403, 404]) {
      expect(reconciliationMayHaveChangedRefunds({ error: new ReconciliationRequestError("x", status) })).toBe(false);
    }
  });

  it("a 5xx without details may have moved refunds (the recovery runs first), so it reloads", () => {
    expect(reconciliationMayHaveChangedRefunds({ error: new ReconciliationRequestError("x", 500) })).toBe(true);
    expect(reconciliationMayHaveChangedRefunds({ error: new ReconciliationRequestError("x", 502) })).toBe(true);
  });
});
