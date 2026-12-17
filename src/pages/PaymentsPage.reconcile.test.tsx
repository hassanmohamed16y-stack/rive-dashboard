/**
 * ADM-02 on the Payments page: the reconcile button shows the real outcome, never a generic
 * success, and links to the orders it mentions. All APIs are mocked.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PaymentsPage from "./PaymentsPage";
import { ToastProvider } from "../components/Toast";
import * as ordersApi from "../api/ordersApi";
import * as paymentsApi from "../api/paymentsApi";
import { REFUNDS_CHANGED_EVENT } from "../utils/refundEvents";

vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "full_admin", hasPermission: () => true }),
}));
vi.mock("../api/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("../api/ordersApi")>("../api/ordersApi");
  return { ...actual, getOrders: vi.fn() };
});
vi.mock("../api/expensesApi", () => ({ getExpenses: vi.fn().mockResolvedValue({ data: [], totalPages: 1 }) }));
vi.mock("../api/paymentsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/paymentsApi")>("../api/paymentsApi");
  return { ...actual, reconcilePayments: vi.fn() };
});

const clean = {
  checkedCount: 4,
  repairedCount: 0,
  manualReviewCount: 0,
  mismatchesCount: 0,
  unlinkedIntentions: 0,
  failedChecks: 0,
  mismatches: [],
  refundRecovery: { released: 0, markedUnknown: 0 },
  unconfirmedRefunds: [],
};

function renderPage() {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/dashboard/payments"]}>
        <Routes>
          <Route path="/dashboard/payments" element={<PaymentsPage />} />
          <Route path="/dashboard/orders/:id" element={<p>ORDER PAGE</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

async function runReconcile() {
  await screen.findByText("المدفوعات وصافي الربح والمصروفات");
  fireEvent.click(screen.getAllByRole("button", { name: /تسوية مع Paymob/ })[0]);
  fireEvent.click(await screen.findByRole("button", { name: "بدء التسوية" }));
  return screen.findByTestId("reconciliation-result");
}

describe("PaymentsPage reconcile result (ADM-02)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(ordersApi.getOrders).mockResolvedValue({
      orders: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      isFallback: false,
    });
  });

  it("a clean result is shown as clean", async () => {
    vi.mocked(paymentsApi.reconcilePayments).mockResolvedValueOnce(paymentsApi.parseReconciliationResult(clean));
    renderPage();
    const result = await runReconcile();
    expect(result).toHaveAttribute("data-outcome", "clean");
    expect(paymentsApi.reconcilePayments).toHaveBeenCalledTimes(1);
  });

  it('discrepancies are never shown as "success"; the order link opens the order', async () => {
    vi.mocked(paymentsApi.reconcilePayments).mockResolvedValueOnce(
      paymentsApi.parseReconciliationResult({
        ...clean,
        mismatchesCount: 1,
        manualReviewCount: 1,
        mismatches: [
          {
            orderId: "cm0x1",
            orderNumber: "RIV-55",
            dbStatus: "PENDING",
            dbPaymentStatus: "PENDING",
            paymobStatus: "PAID",
            details: "amount differs",
          },
        ],
      }),
    );
    renderPage();
    const result = await runReconcile();
    expect(result).toHaveAttribute("data-outcome", "manual_review");
    expect(screen.queryByText("تمت العملية بنجاح")).not.toBeInTheDocument();
    expect(screen.queryByText("اكتملت التسوية: لا توجد فروقات")).not.toBeInTheDocument();
    expect(await screen.findByText("التسوية تحتاج مراجعة يدوية.")).toBeInTheDocument(); // toast
    fireEvent.click(screen.getByRole("link", { name: "RIV-55" }));
    expect(await screen.findByText("ORDER PAGE")).toBeInTheDocument();
  });

  it("a failed request opens the result as failed with the server message", async () => {
    vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
      new paymentsApi.ReconciliationRequestError("Paymob API key is not configured", 503),
    );
    renderPage();
    const result = await runReconcile();
    expect(result).toHaveAttribute("data-outcome", "failed");
    expect(screen.getByTestId("reconciliation-outcome")).toHaveTextContent("Paymob API key is not configured");
  });

  it("an unreadable response is shown as not verified", async () => {
    vi.mocked(paymentsApi.reconcilePayments).mockResolvedValueOnce(
      paymentsApi.parseReconciliationResult({ ...clean, unconfirmedRefunds: null }),
    );
    renderPage();
    const result = await runReconcile();
    expect(result).toHaveAttribute("data-outcome", "incomplete");
    await waitFor(() =>
      expect(screen.getByTestId("reconciliation-unreadable")).toHaveTextContent("unconfirmedRefunds"),
    );
  });

  describe("4ca2d99: a failed Paymob check with the refund recovery reported apart", () => {
    const unknownRefund = {
      orderId: "cm0o1",
      orderNumber: "RIV-77",
      lastEntry: "payment.refund_unconfirmed",
      at: "2026-11-15T10:00:00Z",
      refundId: "rf1",
      status: "UNKNOWN",
    };
    const partialError = (
      status: number,
      body: Record<string, unknown>,
      message = "Paymob API key is not configured",
    ) =>
      new paymentsApi.ReconciliationRequestError(message, status, paymentsApi.parsePartialReconciliation(body, status));
    let events = 0;
    const onEvent = () => {
      events += 1;
    };
    beforeEach(() => {
      events = 0;
      window.addEventListener(REFUNDS_CHANGED_EVENT, onEvent);
    });
    afterEach(() => window.removeEventListener(REFUNDS_CHANGED_EVENT, onEvent));

    it("503 with a good recovery: Paymob shown as not checked, the recovery shown separately, never a success", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
        partialError(503, {
          phases: { paymob: "not_configured", refundRecovery: "ok" },
          complete: false,
          refundRecovery: { released: 1, markedUnknown: 2 },
          unconfirmedRefunds: [unknownRefund],
        }),
      );
      renderPage();
      const result = await runReconcile();
      expect(result).toHaveAttribute("data-outcome", "failed");
      expect(screen.getByTestId("reconciliation-paymob-phase")).toHaveTextContent("Paymob غير مضبوط على السيرفر");
      expect(screen.getByTestId("reconciliation-recovery")).toHaveTextContent("1");
      expect(screen.getByTestId("reconciliation-recovery")).toHaveTextContent("2");
      expect(screen.getByTestId("reconciliation-partial")).toHaveAttribute("data-recovery", "ok");
      expect(screen.getByTestId("reconciliation-unconfirmed")).toHaveTextContent("RIV-77");
      // no success anywhere
      expect(screen.queryByText("اكتملت التسوية: لا توجد فروقات")).not.toBeInTheDocument();
      expect(screen.queryByText("تمت العملية بنجاح")).not.toBeInTheDocument();
      expect(await screen.findByText(/لم يكتمل فحص Paymob/)).toBeInTheDocument();
    });

    it('the refund recovery numbers are not read as confirmed refunds: UNKNOWN stays UNKNOWN, no "confirmed" wording', async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
        partialError(502, {
          phases: { paymob: "failed", refundRecovery: "ok" },
          refundRecovery: { released: 0, markedUnknown: 1 },
          unconfirmedRefunds: [unknownRefund],
        }),
      );
      renderPage();
      await runReconcile();
      const list = screen.getByTestId("reconciliation-unconfirmed");
      expect(list).toHaveTextContent("UNKNOWN");
      expect(list).toHaveTextContent("قد يكون المبلغ أُعيد وقد لا يكون");
      expect(screen.getByTestId("reconciliation-result").textContent).not.toMatch(
        /CONFIRMED|تم تأكيد الاسترداد|استرداد مؤكد/,
      );
      expect(screen.getByTestId("reconciliation-recovery")).toHaveTextContent("أصبحت نتيجة 1 استرداد غير معروفة");
      expect(screen.getByRole("link", { name: "RIV-77" })).toBeInTheDocument();
    });

    it('a failed recovery is shown as failed, never as "none" or zero', async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
        partialError(502, {
          phases: { paymob: "failed", refundRecovery: "failed" },
          complete: false,
          refundRecovery: null,
          unconfirmedRefunds: null,
        }),
      );
      renderPage();
      await runReconcile();
      expect(screen.getByTestId("reconciliation-partial")).toHaveAttribute("data-recovery", "failed");
      expect(screen.getByTestId("reconciliation-recovery")).toHaveTextContent("فشلت استعادة الاستردادات المتوقفة أيضًا");
      expect(screen.getByTestId("reconciliation-unconfirmed")).toHaveTextContent(
        "تعذرت قراءة قائمة الاستردادات غير المؤكدة",
      );
      expect(screen.queryByText("لا يوجد")).not.toBeInTheDocument();
    });

    it("an old 502 / 503 body shows the plain error exactly as before", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
        partialError(503, { message: "Paymob API key is not configured" }),
      );
      renderPage();
      const result = await runReconcile();
      expect(result).toHaveAttribute("data-outcome", "failed");
      expect(screen.getByTestId("reconciliation-outcome")).toHaveTextContent("Paymob API key is not configured");
      expect(screen.queryByTestId("reconciliation-partial")).not.toBeInTheDocument();
    });

    it("complete: false in a 200 answer is incomplete, not clean", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockResolvedValueOnce(
        paymentsApi.parseReconciliationResult({
          ...clean,
          phases: { paymob: "ok", refundRecovery: "failed" },
          complete: false,
          refundRecovery: null,
        }),
      );
      renderPage();
      const result = await runReconcile();
      expect(result).toHaveAttribute("data-outcome", "incomplete");
      expect(screen.getByTestId("reconciliation-recovery")).toHaveTextContent("تعذر تشغيل استعادة");
    });

    it("the Refunds badge reloads exactly once, after the request ended, when the recovery moved refunds", async () => {
      let seenAtEnd = -1;
      vi.mocked(paymentsApi.reconcilePayments).mockImplementationOnce(async () => {
        seenAtEnd = events; // nothing is fired while the request is still running
        throw partialError(503, {
          phases: { paymob: "not_configured", refundRecovery: "ok" },
          refundRecovery: { released: 0, markedUnknown: 1 },
          unconfirmedRefunds: [unknownRefund],
        });
      });
      renderPage();
      await runReconcile();
      expect(seenAtEnd).toBe(0);
      expect(events).toBe(1);
    });

    it("a success that moved refunds reloads the badge once; a success that moved none does not", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockResolvedValueOnce(
        paymentsApi.parseReconciliationResult({
          ...clean,
          refundRecovery: { released: 1, markedUnknown: 1 },
          unconfirmedRefunds: [unknownRefund],
        }),
      );
      renderPage();
      await runReconcile();
      expect(events).toBe(1);
    });

    it("a clean success with nothing moved does not fire the event", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockResolvedValueOnce(paymentsApi.parseReconciliationResult(clean));
      renderPage();
      await runReconcile();
      expect(events).toBe(0);
    });

    it("a request that never reached the backend (or was refused) fires nothing", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
        new paymentsApi.ReconciliationRequestError("Network Error"),
      );
      renderPage();
      await runReconcile();
      expect(events).toBe(0);
    });

    it("a 403 refusal fires nothing", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
        new paymentsApi.ReconciliationRequestError("Forbidden", 403),
      );
      renderPage();
      await runReconcile();
      expect(events).toBe(0);
    });

    it("closing and reopening the result does not fire the event again", async () => {
      vi.mocked(paymentsApi.reconcilePayments).mockRejectedValueOnce(
        partialError(502, {
          phases: { paymob: "failed", refundRecovery: "ok" },
          refundRecovery: { released: 2, markedUnknown: 0 },
          unconfirmedRefunds: [],
        }),
      );
      renderPage();
      await runReconcile();
      expect(events).toBe(1);
      fireEvent.click(screen.getAllByLabelText("إغلاق")[0]);
      await waitFor(() => expect(screen.queryByTestId("reconciliation-result")).not.toBeInTheDocument());
      expect(events).toBe(1);
    });
  });
});
