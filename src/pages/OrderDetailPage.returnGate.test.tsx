/**
 * Phase 4C on the order page: a shipped / delivered card order can only be refunded once the
 * backend says so (approved return). The return panel shows the workflow and reloads the order
 * after every step. APIs mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import OrderDetailPage from "./OrderDetailPage";
import * as ordersApi from "../api/ordersApi";
import * as returnsApi from "../api/returnsApi";
import * as settingsApi from "../api/settingsApi";
import * as alertsApi from "../api/alertsApi";
import type { ReturnRequest } from "../api/returnsApi";

vi.mock("../api/ordersApi");
vi.mock("../api/settingsApi");
vi.mock("../api/alertsApi");
vi.mock("../api/returnsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/returnsApi")>("../api/returnsApi");
  return { ...actual, runReturnAction: vi.fn() };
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

const ret = (over: Partial<ReturnRequest> = {}): ReturnRequest => ({
  id: "ret-1",
  orderId: "ord-a",
  type: "RETURN",
  status: "INSPECTED",
  reason: "Too big",
  note: null,
  source: "admin",
  createdAt: "2026-11-09T10:00:00Z",
  receivedAt: "2026-11-10T10:00:00Z",
  inspectedAt: "2026-11-10T11:00:00Z",
  inspectionResult: "PASSED",
  inspectionNote: "Tags on, unworn",
  decidedAt: null,
  ...over,
});

const order = (id: string, over: Partial<ordersApi.Order> = {}): ordersApi.Order => ({
  id,
  orderNumber: `#${id}`,
  customer: { name: "Sara", email: `${id}@example.com`, phone: "01000000001" },
  shippingAddress: { street: "St", city: "Cairo", country: "EG" },
  items: [{ id: `${id}-i`, name: "Dress", price: 150, quantity: 1, sku: "S1" }],
  status: "delivered" as ordersApi.OrderStatus,
  paymentStatus: "paid",
  paymentMethod: "ONLINE",
  totalAmount: 150,
  currency: "EGP",
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
  history: [],
  refunds: [],
  ...over,
});
const blocked = { allowed: false, code: "REFUND_REQUIRES_APPROVED_RETURN" as const, returnId: null };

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

describe("OrderDetailPage return gate (Phase 4C)", () => {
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

  it("a delivered card order without an approved return: refund disabled with the reason, nothing sent", async () => {
    const o = order("ord-a", { returns: [ret()], refundEligibility: blocked });
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    await renderOrder(o);
    const button = screen.getByRole("button", { name: REFUND_BUTTON });
    expect(button).toBeDisabled();
    expect(screen.getByTestId("refund-unavailable")).toHaveTextContent(/المرتجع|return/);
    fireEvent.click(button);
    expect(ordersApi.refundOrder).not.toHaveBeenCalled();
  });

  it("a shipped card order with no answer from the backend stays disabled (never enabled by default)", async () => {
    const o = order("ord-a", { status: "shipped" as ordersApi.OrderStatus });
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    await renderOrder(o);
    expect(screen.getByRole("button", { name: REFUND_BUTTON })).toBeDisabled();
    expect(screen.getByTestId("refund-unavailable")).toBeInTheDocument();
  });

  it("unchanged: a PAID card order (not shipped) can be refunded as before", async () => {
    const o = order("ord-a", { status: "paid" as ordersApi.OrderStatus });
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed" });
    await renderOrder(o);
    expect(screen.queryByTestId("refund-unavailable")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: REFUND_BUTTON }));
    fireEvent.click(await screen.findByRole("button", { name: "تأكيد الاسترجاع" }));
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledWith("ord-a", undefined, "admin-refund-key-1"));
  });

  it("approving from the order reloads it; only the reloaded eligibility enables the refund", async () => {
    const before = order("ord-a", { returns: [ret()], refundEligibility: blocked });
    const after = order("ord-a", {
      returns: [
        ret({ status: "APPROVED", decidedAt: "2026-11-10T12:00:00Z", decisionNote: "Approved after inspection" }),
      ],
      refundEligibility: { allowed: true, code: null, returnId: "ret-1" },
    });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    // the step's own answer is not trusted for eligibility: only the reload counts
    vi.mocked(returnsApi.runReturnAction).mockResolvedValueOnce(ret({ status: "APPROVED" }));
    await renderOrder(before);
    const panel = screen.getByTestId("order-return-panel");
    expect(panel).toHaveAttribute("data-status", "INSPECTED");
    expect(screen.getByRole("button", { name: REFUND_BUTTON })).toBeDisabled();
    fireEvent.click(within(panel).getByTestId("return-action-approve"));
    fireEvent.change(within(screen.getByTestId("return-action-dialog")).getByRole("textbox"), {
      target: { value: "Approved after inspection" },
    });
    fireEvent.click(screen.getByTestId("return-action-submit"));
    await waitFor(() => expect(ordersApi.getOrderById).toHaveBeenCalledTimes(2));
    expect(returnsApi.runReturnAction).toHaveBeenCalledWith("ret-1", "approve", {
      note: "Approved after inspection",
      result: undefined,
    });
    await waitFor(() => expect(screen.getByTestId("order-return-panel")).toHaveAttribute("data-status", "APPROVED"));
    expect(screen.getByRole("button", { name: REFUND_BUTTON })).not.toBeDisabled();
    expect(ordersApi.refundOrder).not.toHaveBeenCalled(); // approving never refunds by itself
  });

  it("a refusal from the server after a stale page is shown as a refusal, never as a refund", async () => {
    const o = order("ord-a", {
      returns: [ret({ status: "APPROVED", decidedAt: "x" })],
      refundEligibility: { allowed: true, code: null, returnId: "ret-1" },
    });
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({
      kind: "rejected",
      message: "Record the return before refunding it.",
    });
    await renderOrder(o);
    fireEvent.click(screen.getByRole("button", { name: REFUND_BUTTON }));
    fireEvent.click(await screen.findByRole("button", { name: "تأكيد الاسترجاع" }));
    const notice = await screen.findByTestId("refund-outcome");
    expect(notice).toHaveAttribute("data-tone", "error");
    expect(toast.showSuccess).not.toHaveBeenCalled();
    await waitFor(() => expect(ordersApi.getOrderById).toHaveBeenCalledTimes(2)); // reloaded from the server
  });

  it("without returns.approve there is no approve button on the order", async () => {
    perms.current = ["orders.view", "orders.update_status", "orders.refund"];
    const o = order("ord-a", { returns: [ret()], refundEligibility: blocked });
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(o);
    await renderOrder(o);
    expect(
      within(screen.getByTestId("order-return-panel")).queryByTestId("return-action-approve"),
    ).not.toBeInTheDocument();
  });

  it("ADM-03: an open return dialog closes when moving to another order", async () => {
    const a = order("ord-a", { returns: [ret()], refundEligibility: blocked });
    const b = order("ord-b", {
      returns: [
        ret({
          id: "ret-b",
          orderId: "ord-b",
          status: "REQUESTED",
          receivedAt: null,
          inspectedAt: null,
          inspectionResult: null,
        }),
      ],
      refundEligibility: blocked,
    });
    vi.mocked(ordersApi.getOrderById).mockImplementation(async (id: string) => (id === "ord-a" ? a : b));
    await renderOrder(a);
    fireEvent.click(within(screen.getByTestId("order-return-panel")).getByTestId("return-action-approve"));
    expect(screen.getByTestId("return-action-dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("go-b"));
    await screen.findByText("طلب #ord-b");
    expect(screen.queryByTestId("return-action-dialog")).not.toBeInTheDocument();
    expect(returnsApi.runReturnAction).not.toHaveBeenCalled();
  });
});
