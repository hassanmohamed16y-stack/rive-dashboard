/**
 * Phase 4B: refunds API client against the backend contract (eead813 + Phase 4B). apiClient mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AxiosError } from "axios";
import apiClient from "./apiClient";
import {
  getRefundSummary,
  listRefunds,
  refundDisplayState,
  resolveRefund,
  RefundsRequestError,
  RESOLVE_ERROR_CODES,
} from "./refundsApi";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tr } from "../i18n/tr";
import ar from "../i18n/locales/ar.json";
import en from "../i18n/locales/en.json";
import { sampleRefund } from "../test/refundFixtures";

vi.mock("./apiClient");

const axiosError = (status: number | undefined, data?: unknown) =>
  new AxiosError(
    "x",
    status ? "ERR_BAD_RESPONSE" : "ERR_NETWORK",
    undefined,
    undefined,
    status === undefined ? undefined : ({ status, data, statusText: "", headers: {}, config: {} } as never),
  );

beforeEach(() => vi.clearAllMocks());

describe("listRefunds", () => {
  it("sends the filters the backend accepts and returns the rows", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { data: [sampleRefund()], meta: { page: 2, limit: 20, total: 21, totalPages: 2 } },
    });
    const res = await listRefunds({ status: ["UNKNOWN", "FAILED"], page: 2 });
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/refunds", {
      params: { page: 2, limit: 20, status: "UNKNOWN,FAILED" },
    });
    expect(res.meta.totalPages).toBe(2);
    expect(res.data[0].orderNumber).toBe("RIV-1001");
  });

  it("needsReview and orderId filters", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } },
    });
    await listRefunds({ needsReview: true, orderId: "cm0order1" });
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/refunds", {
      params: { page: 1, limit: 20, needsReview: "true", orderId: "cm0order1" },
    });
  });

  it("an unreadable body is an error, never an empty list", async () => {
    for (const data of [{}, { data: "x", meta: {} }, { data: [{ id: 1 }], meta: { page: 1 } }]) {
      vi.mocked(apiClient.get).mockResolvedValueOnce({ data });
      await expect(listRefunds()).rejects.toBeInstanceOf(RefundsRequestError);
    }
  });

  it('a 403 keeps its status (the screen shows "no permission")', async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(axiosError(403, { error: "Insufficient permissions" }));
    await expect(listRefunds()).rejects.toMatchObject({ httpStatus: 403 });
  });
});

describe("getRefundSummary", () => {
  it("returns the server counts", async () => {
    const counts = { UNKNOWN: 2, PENDING: 0, PROCESSING: 1, CONFIRMED: 5, FAILED: 1 };
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { counts, needsReview: 3 } });
    await expect(getRefundSummary()).resolves.toEqual({ counts, needsReview: 3 });
  });

  it("null (no badge) when the summary is missing, malformed or fails", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { needsReview: "3" } });
    await expect(getRefundSummary()).resolves.toBeNull();
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { counts: { UNKNOWN: 1 }, needsReview: 1 } });
    await expect(getRefundSummary()).resolves.toBeNull();
    vi.mocked(apiClient.get).mockRejectedValueOnce(axiosError(403));
    await expect(getRefundSummary()).resolves.toBeNull();
  });
});

describe("refundDisplayState: UNKNOWN is never shown as done", () => {
  it("maps every state", () => {
    expect(refundDisplayState({ status: "UNKNOWN", requiresManualReview: true })).toBe("unverified");
    expect(refundDisplayState({ status: "CONFIRMED", requiresManualReview: false })).toBe("confirmed");
    expect(refundDisplayState({ status: "FAILED", requiresManualReview: false })).toBe("failed");
    expect(refundDisplayState({ status: "PENDING", requiresManualReview: false })).toBe("automatic");
    expect(refundDisplayState({ status: "PROCESSING", requiresManualReview: true })).toBe("investigate");
  });
});

describe("resolveRefund", () => {
  const path = "/api/v1/admin/orders/cm0order1/refunds/rf-1/resolve";

  it("CONFIRMED sends the reference, the trimmed note and the verification, once", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: { refundId: "rf-1", orderId: "cm0order1", status: "CONFIRMED" },
    });
    const res = await resolveRefund("cm0order1", "rf-1", {
      outcome: "CONFIRMED",
      note: "  seen in Paymob  ",
      paymobReference: " PMB-1 ",
      confirmVerified: true,
    });
    expect(res).toEqual({ kind: "resolved", status: "CONFIRMED", replayed: false });
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith(
      path,
      { outcome: "CONFIRMED", note: "seen in Paymob", confirmVerified: true, paymobReference: "PMB-1" },
      { timeout: 30000 },
    );
  });

  it("FAILED never sends a reference", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { status: "FAILED" } });
    await resolveRefund("cm0order1", "rf-1", {
      outcome: "FAILED",
      note: "not in Paymob",
      paymobReference: "PMB-1",
      confirmVerified: true,
    });
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toEqual({
      outcome: "FAILED",
      note: "not in Paymob",
      confirmVerified: true,
    });
  });

  it("a replay is reported as resolved (replayed)", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { status: "CONFIRMED", replayed: true } });
    await expect(
      resolveRefund("cm0order1", "rf-1", {
        outcome: "CONFIRMED",
        note: "seen it",
        paymobReference: "P1",
        confirmVerified: true,
      }),
    ).resolves.toMatchObject({ replayed: true });
  });

  it("409 is a conflict, 400/403 are rejected (with the server code), network/5xx/odd 2xx are ambiguous; never retried", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      axiosError(409, { error: "resolved meanwhile", code: "REFUND_NOT_RESOLVABLE" }),
    );
    await expect(
      resolveRefund("o", "r", { outcome: "FAILED", note: "not there", confirmVerified: true }),
    ).resolves.toMatchObject({ kind: "conflict", code: "REFUND_NOT_RESOLVABLE" });
    vi.mocked(apiClient.post).mockRejectedValueOnce(
      axiosError(400, { error: "ref", code: "REFUND_RESOLUTION_REFERENCE_REQUIRED" }),
    );
    await expect(
      resolveRefund("o", "r", { outcome: "FAILED", note: "not there", confirmVerified: true }),
    ).resolves.toMatchObject({ kind: "rejected", code: "REFUND_RESOLUTION_REFERENCE_REQUIRED" });
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(403, { error: "Insufficient permissions" }));
    await expect(
      resolveRefund("o", "r", { outcome: "FAILED", note: "not there", confirmVerified: true }),
    ).resolves.toMatchObject({ kind: "rejected", httpStatus: 403 });
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(undefined));
    await expect(
      resolveRefund("o", "r", { outcome: "FAILED", note: "not there", confirmVerified: true }),
    ).resolves.toMatchObject({ kind: "ambiguous" });
    vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(502));
    await expect(
      resolveRefund("o", "r", { outcome: "FAILED", note: "not there", confirmVerified: true }),
    ).resolves.toMatchObject({ kind: "ambiguous" });
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ok: true } });
    await expect(
      resolveRefund("o", "r", { outcome: "FAILED", note: "not there", confirmVerified: true }),
    ).resolves.toMatchObject({ kind: "ambiguous" });
    expect(apiClient.post).toHaveBeenCalledTimes(6);
  });

  describe("resolve error translations (Round 3)", () => {
    const input = { outcome: "FAILED" as const, note: "not there", confirmVerified: true };
    // status and kind exactly as the backend sends them (paymob.service.ts resolveUnknownRefund)
    const CASES: Array<[string, number, "rejected" | "conflict"]> = [
      ["REFUND_RESOLUTION_UNVERIFIED", 400, "rejected"],
      ["REFUND_RESOLUTION_NOTE_REQUIRED", 400, "rejected"],
      ["REFUND_RESOLUTION_REFERENCE_REQUIRED", 400, "rejected"],
      ["REFUND_RESOLUTION_REFERENCE_CONFLICT", 400, "rejected"],
      ["REFUND_NOT_FOUND", 404, "rejected"],
      ["REFUND_NOT_RESOLVABLE", 409, "conflict"],
      ["REFUND_REFERENCE_IN_USE", 409, "conflict"],
    ];

    it("the list is every code the backend can send to this screen", () => {
      expect([...RESOLVE_ERROR_CODES].sort()).toEqual(CASES.map(([c]) => c).sort());
      let source: string;
      try {
        source = readFileSync(
          fileURLToPath(new URL("../../../backend/src/payment/paymob.service.ts", import.meta.url)),
          "utf8",
        );
      } catch {
        return; // the backend source is not beside this repository
      }
      const body = source.slice(
        source.indexOf("async resolveUnknownRefund"),
        source.indexOf("private resolutionReplay"),
      );
      const found = [...new Set(body.match(/code: "REFUND_[A-Z_]+"/g)?.map((c) => c.slice(7, -1)) ?? [])].sort();
      expect(found).toEqual([...RESOLVE_ERROR_CODES].sort());
    });

    it.each(CASES)(
      "%s (%i) keeps its kind and shows a translated message, not the code or the backend text",
      async (code, status, kind) => {
        vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(status, { message: "Backend English text", code }));
        const out = await resolveRefund("o", "r", input);
        expect(out).toMatchObject({ kind, code });
        const message = (out as { message: string }).message;
        expect(message).not.toContain(code);
        expect(message).not.toContain("Backend English text");
        expect(message).not.toMatch(/\{\{/);
        expect(message).toBe(tr(`refunds.resolve.errors.${code}`, { v0: 5, v1: 500 }));
      },
    );

    it("every code has both an Arabic and an English text with the same placeholders", () => {
      type Errs = { refunds: { resolve: { errors: Record<string, string> } } };
      const arE = (ar as unknown as Errs).refunds.resolve.errors;
      const enE = (en as unknown as Errs).refunds.resolve.errors;
      expect(Object.keys(arE).sort()).toEqual([...RESOLVE_ERROR_CODES].sort());
      expect(Object.keys(enE).sort()).toEqual([...RESOLVE_ERROR_CODES].sort());
      for (const code of RESOLVE_ERROR_CODES) {
        expect(arE[code].trim()).not.toBe("");
        expect(enE[code].trim()).not.toBe("");
        expect((arE[code].match(/\{\{\w+\}\}/g) ?? []).sort()).toEqual((enE[code].match(/\{\{\w+\}\}/g) ?? []).sort());
      }
    });

    it("an unknown code is not translated: the server text is kept, and the kind still follows the status", async () => {
      vi.mocked(apiClient.post).mockRejectedValueOnce(
        axiosError(400, { message: "Something new happened", code: "REFUND_RESOLUTION_SOMETHING_NEW" }),
      );
      const rejected = await resolveRefund("o", "r", input);
      expect(rejected).toMatchObject({ kind: "rejected", code: "REFUND_RESOLUTION_SOMETHING_NEW" });
      expect((rejected as { message: string }).message).toContain("Something new happened");
      vi.mocked(apiClient.post).mockRejectedValueOnce(
        axiosError(409, { message: "Odd conflict", code: "REFUND_UNHEARD_OF" }),
      );
      const conflict = await resolveRefund("o", "r", input);
      expect(conflict).toMatchObject({ kind: "conflict" });
      expect((conflict as { message: string }).message).toContain("Odd conflict");
    });

    it("a known code on a server error is still ambiguous (the outcome is not known), never a translated rejection", async () => {
      vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(502, { message: "x", code: "REFUND_NOT_RESOLVABLE" }));
      expect(await resolveRefund("o", "r", input)).toMatchObject({ kind: "ambiguous" });
    });

    it("no code at all (e.g. a permission refusal) keeps the usual handling", async () => {
      vi.mocked(apiClient.post).mockRejectedValueOnce(axiosError(403, { error: "Insufficient permissions" }));
      expect(await resolveRefund("o", "r", input)).toMatchObject({ kind: "rejected", httpStatus: 403 });
    });
  });
});
