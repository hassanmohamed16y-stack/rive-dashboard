/**
 * ADM-02: what the reconcile result window shows for each outcome.
 */
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ReconciliationResultModal from "./ReconciliationResultModal";
import { parsePartialReconciliation, parseReconciliationResult } from "../api/paymentsApi";

const base = {
  checkedCount: 5,
  repairedCount: 0,
  manualReviewCount: 0,
  mismatchesCount: 0,
  unlinkedIntentions: 0,
  failedChecks: 0,
  mismatches: [] as unknown[],
  refundRecovery: { released: 0, markedUnknown: 0 } as unknown,
  unconfirmedRefunds: [] as unknown[] | null,
};

const show = (raw: unknown, errorMessage?: string) =>
  render(
    <MemoryRouter>
      <ReconciliationResultModal
        report={raw === undefined ? null : parseReconciliationResult(raw)}
        errorMessage={errorMessage}
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );

describe("ReconciliationResultModal (ADM-02)", () => {
  it("a clean result says so and shows every count", () => {
    show(base);
    const dialog = screen.getByTestId("reconciliation-result");
    expect(dialog).toHaveAttribute("data-outcome", "clean");
    expect(screen.getByTestId("reconciliation-outcome")).toHaveTextContent("اكتملت التسوية: لا توجد فروقات");
    expect(screen.getByTestId("count-checkedCount")).toHaveTextContent("5");
    for (const f of ["repairedCount", "manualReviewCount", "mismatchesCount", "unlinkedIntentions", "failedChecks"]) {
      expect(screen.getByTestId(`count-${f}`)).toHaveTextContent("0");
    }
    expect(screen.queryByTestId("reconciliation-unreadable")).not.toBeInTheDocument();
  });

  it("mismatches are listed with a link to their order and the result is not shown as clean", () => {
    show({
      ...base,
      mismatchesCount: 2,
      manualReviewCount: 2,
      mismatches: [
        {
          orderId: "cm0abc",
          orderNumber: "RIV-1",
          dbStatus: "PENDING",
          dbPaymentStatus: "PENDING",
          paymobStatus: "PAID",
          details: "amount differs",
        },
        {
          orderId: "../../settings",
          orderNumber: "RIV-2",
          dbStatus: "PAID",
          dbPaymentStatus: "PAID",
          paymobStatus: "PENDING",
          details: "no link",
        },
      ],
    });
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "manual_review");
    expect(screen.getByTestId("reconciliation-outcome")).not.toHaveTextContent("لا توجد فروقات");
    const list = screen.getByTestId("reconciliation-mismatch-list");
    expect(within(list).getByRole("link", { name: "RIV-1" })).toHaveAttribute("href", "/dashboard/orders/cm0abc");
    expect(within(list).queryByRole("link", { name: "RIV-2" })).not.toBeInTheDocument(); // unsafe id: text only
    expect(within(list).getByText("RIV-2")).toBeInTheDocument();
    expect(list).toHaveTextContent("amount differs");
  });

  it("unconfirmed refunds are listed with their order link and status", () => {
    show({
      ...base,
      unconfirmedRefunds: [
        {
          orderId: "cm0r1",
          orderNumber: "RIV-7",
          lastEntry: "payment.refund_unconfirmed",
          at: "2026-11-07T10:00:00Z",
          refundId: "rf1",
          status: "UNKNOWN",
        },
      ],
    });
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "manual_review");
    const list = screen.getByTestId("reconciliation-unconfirmed");
    expect(within(list).getByRole("link", { name: "RIV-7" })).toHaveAttribute("href", "/dashboard/orders/cm0r1");
    expect(list).toHaveTextContent("UNKNOWN");
  });

  it("unlinked sessions and repaired items show as discrepancies", () => {
    show({ ...base, unlinkedIntentions: 2, repairedCount: 1 });
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "discrepancies");
    expect(screen.getByTestId("count-unlinkedIntentions")).toHaveTextContent("2");
    expect(screen.getByTestId("count-repairedCount")).toHaveTextContent("1");
  });

  it("failed checks show the result as not verified", () => {
    show({ ...base, failedChecks: 3 });
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "incomplete");
    expect(screen.getByTestId("reconciliation-outcome")).toHaveTextContent("تعذر التحقق من النتائج بالكامل");
  });

  it("null lists and missing counts are shown as unavailable, with a warning naming them", () => {
    const { checkedCount: _c, ...rest } = base;
    void _c;
    show({ ...rest, unconfirmedRefunds: null, refundRecovery: null });
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "incomplete");
    expect(screen.getByTestId("reconciliation-unreadable")).toHaveTextContent("checkedCount");
    expect(screen.getByTestId("reconciliation-unreadable")).toHaveTextContent("unconfirmedRefunds");
    expect(screen.getByTestId("count-checkedCount")).toHaveTextContent("غير متاح");
    expect(screen.getByTestId("reconciliation-unconfirmed")).toHaveTextContent("هذا لا يعني أنه لا توجد استردادات");
    expect(screen.getByTestId("reconciliation-recovery")).toHaveTextContent("تعذر تشغيل استعادة الاستردادات");
  });

  it("a malformed response is never shown as clean", () => {
    show({ message: "تمت", matchedCount: 3 });
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "incomplete");
    expect(screen.queryByText("اكتملت التسوية: لا توجد فروقات")).not.toBeInTheDocument();
  });

  it("a failed request shows the failure and the server message, and no counts", () => {
    show(undefined, "Paymob reconciliation failed: 3 out of 4 provider calls failed");
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "failed");
    expect(screen.getByTestId("reconciliation-outcome")).toHaveTextContent("فشلت التسوية");
    expect(screen.getByTestId("reconciliation-outcome")).toHaveTextContent("3 out of 4");
    expect(screen.queryByTestId("reconciliation-counts")).not.toBeInTheDocument();
  });

  it("Phase 4B: unconfirmed refunds link to the Refunds to check screen; none listed means no link", () => {
    show({
      ...base,
      unconfirmedRefunds: [
        {
          orderId: "cm0r1",
          orderNumber: "RIV-7",
          lastEntry: "payment.refund_unconfirmed",
          at: "2026-11-07T10:00:00Z",
          refundId: "rf1",
          status: "UNKNOWN",
        },
      ],
    });
    expect(screen.getByTestId("reconciliation-open-refunds")).toHaveAttribute(
      "href",
      "/dashboard/refunds?filter=needs_review",
    );
  });

  it("Phase 4B: no refunds-screen link when there is nothing unconfirmed", () => {
    show(base);
    expect(screen.queryByTestId("reconciliation-open-refunds")).not.toBeInTheDocument();
  });

  describe("ReconciliationResultModal: Paymob failed (502 / 503), refund recovery reported apart", () => {
    const showPartial = (body: Record<string, unknown>, message = "Paymob reconciliation failed") =>
      render(
        <MemoryRouter>
          <ReconciliationResultModal
            report={null}
            errorMessage={message}
            partial={parsePartialReconciliation(body, 502)}
            onClose={vi.fn()}
          />
        </MemoryRouter>,
      );

    it("shows the Paymob failure as an error and the recovery counts in their own section", () => {
      showPartial({
        phases: { paymob: "failed", refundRecovery: "ok" },
        complete: false,
        refundRecovery: { released: 2, markedUnknown: 3 },
        unconfirmedRefunds: [],
      });
      expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "failed");
      expect(screen.getByTestId("reconciliation-outcome")).toHaveAttribute("role", "alert");
      expect(screen.getByTestId("reconciliation-paymob-phase")).toBeInTheDocument();
      const recovery = screen.getByTestId("reconciliation-recovery");
      expect(recovery).toHaveTextContent("2");
      expect(recovery).toHaveTextContent("3");
      expect(screen.queryByTestId("reconciliation-counts")).not.toBeInTheDocument(); // no payment counts were produced
    });

    it('a recovery the server could not run is shown as failed, and an unreadable list is never "none"', () => {
      showPartial({
        phases: { paymob: "failed", refundRecovery: "failed" },
        refundRecovery: null,
        unconfirmedRefunds: null,
      });
      expect(screen.getByTestId("reconciliation-partial")).toHaveAttribute("data-recovery", "failed");
      expect(screen.getByTestId("reconciliation-recovery").className).toMatch(/red/);
      expect(screen.getByTestId("reconciliation-unconfirmed")).toHaveTextContent("تعذرت قراءة");
    });

    it("no readable recovery information says unavailable, not zero", () => {
      showPartial({ phases: { paymob: "not_configured" } });
      expect(screen.getByTestId("reconciliation-partial")).toHaveAttribute("data-recovery", "unavailable");
      expect(screen.getByTestId("reconciliation-recovery")).toHaveTextContent("تعذر تشغيل استعادة");
    });

    it("without details the plain failure window is unchanged", () => {
      render(
        <MemoryRouter>
          <ReconciliationResultModal report={null} errorMessage="boom" partial={null} onClose={vi.fn()} />
        </MemoryRouter>,
      );
      expect(screen.queryByTestId("reconciliation-partial")).not.toBeInTheDocument();
      expect(screen.getByTestId("reconciliation-outcome")).toHaveTextContent("boom");
    });
  });
});

describe("ReconciliationResultModal: scan progress and recovery batches (F-03, F-10)", () => {
  const full = {
    ...base,
    invalidRecords: 0,
    scan: { pages: 5, scanned: 1000, hasMore: true, nextCursor: "c", resumed: false },
    phases: { paymob: "ok", refundRecovery: "ok" },
    complete: false,
  };

  it("a scan that stopped early is shown as incomplete and says how to continue", () => {
    show(full);
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "incomplete");
    const notes = screen.getByTestId("reconciliation-progress-notes");
    expect(notes).toHaveTextContent("لم ينتهِ فحص الطلبات");
    expect(notes).toHaveTextContent("1000");
    expect(notes).toHaveTextContent("شغّل التسوية مرة أخرى");
  });

  it("unusable records and leftover or failed refund recovery are listed, never hidden", () => {
    show({
      ...full,
      scan: { pages: 1, scanned: 4, hasMore: false, nextCursor: null, resumed: true },
      complete: false,
      invalidRecords: 2,
      refundRecovery: { released: 1, markedUnknown: 0, failed: 3, hasMore: true },
    });
    const notes = screen.getByTestId("reconciliation-progress-notes");
    expect(notes).toHaveTextContent("أكملت هذه التسوية من حيث توقف");
    expect(notes).toHaveTextContent("2 طلب");
    expect(notes).toHaveTextContent("ما زالت هناك استردادات متوقفة");
    expect(notes).toHaveTextContent("3 استرداد");
  });

  it("a finished scan shows no progress notes", () => {
    show({
      ...base,
      scan: { pages: 1, scanned: 5, hasMore: false, nextCursor: null, resumed: false },
      invalidRecords: 0,
    });
    expect(screen.queryByTestId("reconciliation-progress-notes")).not.toBeInTheDocument();
  });
});

describe("ReconciliationResultModal: why a scan stopped, deferred and rejected lookups (campaign 2)", () => {
  const stopped = (over: Record<string, unknown>) => ({
    ...base,
    invalidRecords: 0,
    deferredChecks: 0,
    providerRejected: 0,
    complete: false,
    phases: { paymob: "ok", refundRecovery: "ok" },
    scan: { pages: 1, scanned: 5, hasMore: true, nextCursor: "c", resumed: false, stoppedReason: "rate_limited" },
    ...over,
  });

  it("a rate-limit stop, deferred lookups and rejected references are each listed in plain words", () => {
    show(stopped({ deferredChecks: 2, providerRejected: 3 }));
    const notes = screen.getByTestId("reconciliation-progress-notes");
    expect(notes).toHaveTextContent("أوقفت Paymob الفحص مؤقتًا");
    expect(notes).toHaveTextContent("تعذر إكمال 2 فحص");
    expect(notes).toHaveTextContent("3 معاملة");
    expect(screen.getByTestId("reconciliation-result")).toHaveAttribute("data-outcome", "incomplete");
  });

  it("a time-budget stop says nothing was left half checked", () => {
    show(
      stopped({
        scan: { pages: 1, scanned: 5, hasMore: true, nextCursor: "c", resumed: false, stoppedReason: "time_budget" },
      }),
    );
    expect(screen.getByTestId("reconciliation-progress-notes")).toHaveTextContent("حدّ الوقت");
  });
});
