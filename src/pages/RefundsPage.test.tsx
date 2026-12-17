/**
 * Phase 4B: Refunds to check screen. The API module is mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RefundsPage from "./RefundsPage";
import * as refundsApi from "../api/refundsApi";
import { sampleRefund } from "../test/refundFixtures";

vi.mock("../api/refundsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/refundsApi")>("../api/refundsApi");
  return { ...actual, listRefunds: vi.fn(), resolveRefund: vi.fn() };
});
const perms = { current: ["refunds.view", "refunds.resolve"] };
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ hasPermission: (k: string) => perms.current.includes(k) }),
}));
const toast = { showSuccess: vi.fn(), showError: vi.fn() };
vi.mock("../components/Toast", () => ({ useToast: () => toast }));

const page = (data: refundsApi.AdminRefund[], meta = { page: 1, limit: 20, total: data.length, totalPages: 1 }) => ({
  data,
  meta,
});

function renderAt(url = "/dashboard/refunds") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/dashboard/refunds" element={<RefundsPage />} />
        <Route path="/dashboard/orders/:id" element={<p>ORDER PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("RefundsPage (Phase 4B)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    perms.current = ["refunds.view", "refunds.resolve"];
  });

  it('opens on "needs review", shows a loading state, then the refunds', async () => {
    let finish: (v: refundsApi.RefundListResult) => void = () => undefined;
    vi.mocked(refundsApi.listRefunds).mockImplementationOnce(() => new Promise((r) => (finish = r)));
    renderAt();
    expect(screen.getByTestId("refunds-loading")).toBeInTheDocument();
    expect(refundsApi.listRefunds).toHaveBeenCalledWith({ page: 1, limit: 20, needsReview: true });
    finish(page([sampleRefund()]));
    expect(await screen.findByTestId("refund-row")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "تحتاج مراجعة" })).toHaveAttribute("aria-selected", "true");
  });

  it('an UNKNOWN refund is shown as "could not be verified", never as done, with its review reason and amount', async () => {
    vi.mocked(refundsApi.listRefunds).mockResolvedValueOnce(page([sampleRefund()]));
    renderAt();
    const row = await screen.findByTestId("refund-row");
    expect(within(row).getByTestId("refund-state")).toHaveAttribute("data-state", "unverified");
    expect(within(row).getByTestId("refund-state")).not.toHaveTextContent("تم تأكيد الاسترداد");
    expect(within(row).getByTestId("refund-review-reason")).toHaveTextContent("لم يؤكد Paymob");
    expect(within(row).getByTestId("refund-amount")).toHaveTextContent("150.00 EGP");
    expect(within(row).getByText("987654")).toBeInTheDocument();
  });

  it("each state renders distinctly", async () => {
    vi.mocked(refundsApi.listRefunds).mockResolvedValueOnce(
      page([
        sampleRefund({ id: "a", status: "PENDING", requiresManualReview: false, reviewReason: null }),
        sampleRefund({ id: "b", status: "PROCESSING", requiresManualReview: true, reviewReason: "STALE_PROCESSING" }),
        sampleRefund({
          id: "c",
          status: "CONFIRMED",
          requiresManualReview: false,
          reviewReason: null,
          paymobRefundId: "PMB-9",
        }),
        sampleRefund({ id: "d", status: "FAILED", requiresManualReview: false, reviewReason: null }),
        sampleRefund({ id: "e", status: "UNKNOWN" }),
      ]),
    );
    renderAt("/dashboard/refunds?filter=all");
    await screen.findAllByTestId("refund-row");
    expect(screen.getAllByTestId("refund-state").map((el) => el.getAttribute("data-state"))).toEqual([
      "automatic",
      "investigate",
      "confirmed",
      "failed",
      "unverified",
    ]);
  });

  it('filters: each state tab asks the server for that state; "all" asks for everything', async () => {
    vi.mocked(refundsApi.listRefunds).mockResolvedValue(page([]));
    renderAt();
    await screen.findByTestId("refunds-empty");
    for (const [label, status] of [
      ["نتيجة غير معروفة", "UNKNOWN"],
      ["في الانتظار", "PENDING"],
      ["قيد التنفيذ", "PROCESSING"],
      ["مؤكدة", "CONFIRMED"],
      ["فاشلة", "FAILED"],
    ] as const) {
      fireEvent.click(screen.getByRole("tab", { name: label }));
      await waitFor(() =>
        expect(refundsApi.listRefunds).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: [status] }),
      );
    }
    fireEvent.click(screen.getByRole("tab", { name: "الكل" }));
    await waitFor(() => expect(refundsApi.listRefunds).toHaveBeenLastCalledWith({ page: 1, limit: 20 }));
  });

  it("pagination moves through pages", async () => {
    vi.mocked(refundsApi.listRefunds).mockResolvedValue(
      page([sampleRefund()], { page: 1, limit: 20, total: 45, totalPages: 3 }),
    );
    renderAt("/dashboard/refunds?filter=all");
    expect(await screen.findByTestId("refunds-page")).toHaveTextContent("صفحة 1 من 3");
    expect(screen.getByRole("button", { name: "السابق" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "التالي" }));
    await waitFor(() => expect(refundsApi.listRefunds).toHaveBeenLastCalledWith({ page: 2, limit: 20 }));
  });

  it("empty, error (with retry) and permission-denied states", async () => {
    vi.mocked(refundsApi.listRefunds).mockResolvedValueOnce(page([]));
    renderAt();
    expect(await screen.findByTestId("refunds-empty")).toHaveTextContent("لا يوجد استرداد يحتاج مراجعة الآن");
  });

  it("a load error shows the message and a retry", async () => {
    vi.mocked(refundsApi.listRefunds)
      .mockRejectedValueOnce(new refundsApi.RefundsRequestError("Server down", 500))
      .mockResolvedValueOnce(page([sampleRefund()]));
    renderAt();
    expect(await screen.findByTestId("refunds-error")).toHaveTextContent("Server down");
    fireEvent.click(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(await screen.findByTestId("refund-row")).toBeInTheDocument();
  });

  it("without refunds.view, or when the server answers 403, the screen says so and lists nothing", async () => {
    perms.current = [];
    renderAt();
    expect(screen.getByTestId("refunds-denied")).toBeInTheDocument();
    expect(refundsApi.listRefunds).not.toHaveBeenCalled();
  });

  it("a 403 from the server shows the permission message", async () => {
    vi.mocked(refundsApi.listRefunds).mockRejectedValueOnce(new refundsApi.RefundsRequestError("Forbidden", 403));
    renderAt();
    expect(await screen.findByTestId("refunds-denied")).toBeInTheDocument();
  });

  it("the order number links to the order", async () => {
    vi.mocked(refundsApi.listRefunds).mockResolvedValueOnce(page([sampleRefund()]));
    renderAt();
    fireEvent.click(await screen.findByRole("link", { name: "RIV-1001" }));
    expect(await screen.findByText("ORDER PAGE")).toBeInTheDocument();
  });

  it("the resolve action appears only for UNKNOWN refunds and only with refunds.resolve", async () => {
    vi.mocked(refundsApi.listRefunds).mockResolvedValue(
      page([
        sampleRefund({ id: "u" }),
        sampleRefund({ id: "c", status: "CONFIRMED", requiresManualReview: false, reviewReason: null }),
      ]),
    );
    renderAt("/dashboard/refunds?filter=all");
    await screen.findAllByTestId("refund-row");
    expect(screen.getAllByRole("button", { name: "سجّل ما يظهره Paymob" })).toHaveLength(1);
  });

  it("a viewer without refunds.resolve sees the refund but cannot resolve it", async () => {
    perms.current = ["refunds.view"];
    vi.mocked(refundsApi.listRefunds).mockResolvedValueOnce(page([sampleRefund()]));
    renderAt();
    await screen.findByTestId("refund-row");
    expect(screen.queryByRole("button", { name: "سجّل ما يظهره Paymob" })).not.toBeInTheDocument();
    expect(screen.getByText(/حسم الاستردادات/)).toBeInTheDocument();
  });

  it("after a resolution the list is reloaded and the badge is told to refresh", async () => {
    vi.mocked(refundsApi.listRefunds)
      .mockResolvedValueOnce(page([sampleRefund()]))
      .mockResolvedValueOnce(page([]));
    vi.mocked(refundsApi.resolveRefund).mockResolvedValueOnce({
      kind: "resolved",
      status: "CONFIRMED",
      replayed: false,
    });
    const changed = vi.fn();
    window.addEventListener("rive:refunds-changed", changed);
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "سجّل ما يظهره Paymob" }));
    fireEvent.click(screen.getByRole("radio", { name: /المبلغ أُعيد للعميل/ }));
    fireEvent.change(screen.getByLabelText("رقم عملية الاسترداد في Paymob"), { target: { value: "PMB-5" } });
    fireEvent.change(screen.getByLabelText("ملاحظة (ما الذي راجعته)"), {
      target: { value: "Seen in Paymob as refunded" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "حفظ القرار" }));
    await waitFor(() => expect(refundsApi.listRefunds).toHaveBeenCalledTimes(2));
    expect(changed).toHaveBeenCalledTimes(1);
    expect(toast.showSuccess).toHaveBeenCalled();
    expect(refundsApi.resolveRefund).toHaveBeenCalledTimes(1);
    window.removeEventListener("rive:refunds-changed", changed);
  });
});
