/**
 * Phase 4B on the order page: refund attempts are listed, an open attempt blocks a new refund,
 * and an UNKNOWN attempt can be resolved by someone with refunds.resolve. APIs mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import OrderDetailPage from "./OrderDetailPage";
import * as ordersApi from "../api/ordersApi";
import * as refundsApi from "../api/refundsApi";
import * as settingsApi from "../api/settingsApi";
import * as alertsApi from "../api/alertsApi";
import { sampleRefund } from "../test/refundFixtures";

vi.mock("../api/ordersApi");
vi.mock("../api/settingsApi");
vi.mock("../api/alertsApi");
vi.mock("../api/refundsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/refundsApi")>("../api/refundsApi");
  return { ...actual, resolveRefund: vi.fn() };
});
vi.mock("../api/customersApi", () => ({ getCustomerByEmail: vi.fn().mockRejectedValue(new Error("Not found")) }));
const perms = { current: ["*"] as string[] };
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({
    currentRole: "full_admin",
    hasPermission: (k: string) => perms.current.includes("*") || perms.current.includes(k),
  }),
}));
const toast = { showSuccess: vi.fn(), showError: vi.fn() };
vi.mock("../components/Toast", () => ({ useToast: () => toast }));

const REFUND_BUTTON = /استرجاع المبلغ/;

const order = (id: string, refunds: refundsApi.AdminRefund[]): ordersApi.Order => ({
  id,
  orderNumber: `#${id}`,
  customer: { name: "Sara", email: `${id}@example.com`, phone: "01000000001" },
  shippingAddress: { street: "St", city: "Cairo", country: "EG" },
  items: [{ id: `${id}-i`, name: "Dress", price: 150, quantity: 1, sku: "S1" }],
  status: "paid" as ordersApi.OrderStatus,
  paymentStatus: "paid",
  paymentMethod: "ONLINE",
  totalAmount: 150,
  currency: "EGP",
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
  history: [],
  refunds,
});

const Nav: React.FC = () => {
  const navigate = useNavigate();
  return <button hidden data-testid="go-b" onClick={() => navigate("/dashboard/orders/ord-b")} />;
};

async function renderOrder(o: ordersApi.Order) {
  render(
    <MemoryRouter initialEntries={[`/dashboard/orders/${o.id}`]}>
      <Nav />
      <Routes>
        <Route path="/dashboard/orders/:id" element={<OrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText(`طلب ${o.orderNumber}`);
}

describe("OrderDetailPage refund attempts (Phase 4B)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    perms.current = ["*"];
    const actual = await vi.importActual<typeof ordersApi>("../api/ordersApi");
    vi.mocked(settingsApi.getStoreSettings).mockResolvedValue({ storeName: "RIVE" });
    vi.mocked(alertsApi.getAlertSettings).mockResolvedValue(alertsApi.DEFAULT_ALERT_SETTINGS);
    vi.mocked(ordersApi.getInternalNotes).mockResolvedValue([]);
    vi.mocked(ordersApi.isCardPayment).mockImplementation(actual.isCardPayment);
    vi.mocked(ordersApi.getSelectableOrderStatuses).mockImplementation(actual.getSelectableOrderStatuses);
    vi.mocked(ordersApi.createRefundIdempotencyKey).mockImplementation(() => "admin-refund-key-1");
  });

  it("lists every attempt; an UNKNOWN one blocks a new refund (button disabled, nothing sent)", async () => {
    const o = order("ord-a", [
      sampleRefund({ orderId: "ord-a" }),
      sampleRefund({ id: "rf-0", orderId: "ord-a", status: "FAILED", requiresManualReview: false, reviewReason: null }),
    ]);
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    await renderOrder(o);
    expect(screen.getByTestId("order-refund-attempts")).toBeInTheDocument();
    expect(screen.getAllByTestId("refund-row")).toHaveLength(2);
    expect(screen.getAllByTestId("refund-state").map((e) => e.getAttribute("data-state"))).toEqual([
      "unverified",
      "failed",
    ]);
    expect(screen.getByTestId("order-refund-blocked")).toBeInTheDocument();
    const refundButton = screen.getByRole("button", { name: REFUND_BUTTON });
    expect(refundButton).toBeDisabled();
    fireEvent.click(refundButton);
    expect(ordersApi.refundOrder).not.toHaveBeenCalled();
  });

  it.each(["PENDING", "PROCESSING"] as const)("a %s attempt also blocks a new refund", async (status) => {
    const o = order("ord-a", [
      sampleRefund({ orderId: "ord-a", status, requiresManualReview: false, reviewReason: null }),
    ]);
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    await renderOrder(o);
    expect(screen.getByRole("button", { name: REFUND_BUTTON })).toBeDisabled();
  });

  it("only FAILED attempts: a new refund is allowed (Phase 4A key flow unchanged)", async () => {
    const o = order("ord-a", [
      sampleRefund({ orderId: "ord-a", status: "FAILED", requiresManualReview: false, reviewReason: null }),
    ]);
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed" });
    await renderOrder(o);
    expect(screen.queryByTestId("order-refund-blocked")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: REFUND_BUTTON }));
    fireEvent.click(await screen.findByRole("button", { name: "تأكيد الاسترجاع" }));
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledWith("ord-a", undefined, "admin-refund-key-1"));
  });

  it("resolving the UNKNOWN attempt from the order reloads the order; no refund is sent", async () => {
    const before = order("ord-a", [sampleRefund({ orderId: "ord-a" })]);
    const after = {
      ...before,
      status: "refunded" as ordersApi.OrderStatus,
      paymentStatus: "refunded" as const,
      refunds: [
        sampleRefund({
          orderId: "ord-a",
          status: "CONFIRMED",
          requiresManualReview: false,
          reviewReason: null,
          paymobRefundId: "PMB-5",
        }),
      ],
    };
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    vi.mocked(refundsApi.resolveRefund).mockResolvedValueOnce({
      kind: "resolved",
      status: "CONFIRMED",
      replayed: false,
    });
    await renderOrder(before);
    fireEvent.click(screen.getByRole("button", { name: "سجّل ما يظهره Paymob" }));
    fireEvent.click(screen.getByRole("radio", { name: /المبلغ أُعيد للعميل/ }));
    fireEvent.change(screen.getByLabelText("رقم عملية الاسترداد في Paymob"), { target: { value: "PMB-5" } });
    fireEvent.change(screen.getByLabelText("ملاحظة (ما الذي راجعته)"), {
      target: { value: "Seen in Paymob as refunded" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "حفظ القرار" }));
    await waitFor(() => expect(ordersApi.getOrderById).toHaveBeenCalledTimes(2));
    expect(refundsApi.resolveRefund).toHaveBeenCalledWith(
      "ord-a",
      "rf-1",
      expect.objectContaining({ outcome: "CONFIRMED", paymobReference: "PMB-5" }),
    );
    expect(ordersApi.refundOrder).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getAllByTestId("refund-state")[0]).toHaveAttribute("data-state", "confirmed"));
  });

  it("without refunds.resolve there is no resolve action on the order", async () => {
    perms.current = ["orders.view", "orders.refund"];
    const o = order("ord-a", [sampleRefund({ orderId: "ord-a" })]);
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    await renderOrder(o);
    expect(screen.queryByRole("button", { name: "سجّل ما يظهره Paymob" })).not.toBeInTheDocument();
  });

  it("ADM-03: an open resolve dialog closes when moving to another order", async () => {
    const a = order("ord-a", [sampleRefund({ orderId: "ord-a" })]);
    const b = order("ord-b", []);
    vi.mocked(ordersApi.getOrderById).mockImplementation(async (id: string) => (id === "ord-a" ? a : b));
    await renderOrder(a);
    fireEvent.click(screen.getByRole("button", { name: "سجّل ما يظهره Paymob" }));
    expect(screen.getByTestId("refund-resolve-dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("go-b"));
    await screen.findByText("طلب #ord-b");
    expect(screen.queryByTestId("refund-resolve-dialog")).not.toBeInTheDocument();
    expect(refundsApi.resolveRefund).not.toHaveBeenCalled();
  });
});
