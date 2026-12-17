/**
 * ADM-03: refund state belongs to one order. The order page stays mounted when the route moves
 * from /orders/A to /orders/B (same <Route> element), so the idempotency key and the refund notice
 * must not leak from A to B. The API module is mocked; no request leaves the test.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import OrderDetailPage from "./OrderDetailPage";
import * as ordersApi from "../api/ordersApi";
import * as settingsApi from "../api/settingsApi";
import * as alertsApi from "../api/alertsApi";

vi.mock("../api/ordersApi");
vi.mock("../api/settingsApi");
vi.mock("../api/alertsApi");
vi.mock("../api/customersApi", () => ({
  getCustomerByEmail: vi.fn().mockRejectedValue(new Error("Not found")),
}));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "full_admin", hasPermission: () => true }),
}));
const toast = { showSuccess: vi.fn(), showError: vi.fn() };
vi.mock("../components/Toast", () => ({ useToast: () => toast }));

const REFUND_BUTTON = /استرجاع المبلغ/;
const CONFIRM_BUTTON = "تأكيد الاسترجاع";

const cardOrder = (id: string, orderNumber: string): ordersApi.Order => ({
  id,
  orderNumber,
  customer: { name: "Sara", email: `${id}@example.com`, phone: "01000000001" },
  shippingAddress: { street: "St", city: "Cairo", country: "EG" },
  items: [{ id: `${id}-i1`, name: "Dress", price: 150, quantity: 1, sku: "S1" }],
  status: "paid" as ordersApi.OrderStatus,
  paymentStatus: "paid",
  paymentMethod: "ONLINE",
  totalAmount: 150,
  currency: "EGP",
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
  history: [],
});
const ORDERS: Record<string, ordersApi.Order> = {
  "ord-a": cardOrder("ord-a", "#A100"),
  "ord-b": cardOrder("ord-b", "#B200"),
};

/** Moves the router without unmounting the order page (in-app navigation, like GlobalSearch). */
const Navigator: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div hidden>
      {Object.keys(ORDERS).map((id) => (
        <button key={id} type="button" data-testid={`go-${id}`} onClick={() => navigate(`/dashboard/orders/${id}`)} />
      ))}
    </div>
  );
};

async function renderAt(id: string) {
  render(
    <MemoryRouter initialEntries={[`/dashboard/orders/${id}`]}>
      <Navigator />
      <Routes>
        <Route path="/dashboard/orders/:id" element={<OrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText(`طلب ${ORDERS[id].orderNumber}`);
}

const goTo = (id: string) => fireEvent.click(screen.getByTestId(`go-${id}`));

async function navigateTo(id: string) {
  goTo(id);
  await screen.findByText(`طلب ${ORDERS[id].orderNumber}`);
}

async function confirmRefund() {
  fireEvent.click(screen.getByRole("button", { name: REFUND_BUTTON }));
  fireEvent.click(await screen.findByRole("button", { name: CONFIRM_BUTTON }));
}

const keysUsed = () => vi.mocked(ordersApi.refundOrder).mock.calls.map((c) => [c[0], c[2]]);

describe("OrderDetailPage refund state per order (ADM-03)", () => {
  let keySeq = 0;
  beforeEach(async () => {
    vi.clearAllMocks();
    keySeq = 0;
    const actual = await vi.importActual<typeof ordersApi>("../api/ordersApi");
    vi.mocked(settingsApi.getStoreSettings).mockResolvedValue({ storeName: "RIVE" });
    vi.mocked(alertsApi.getAlertSettings).mockResolvedValue(alertsApi.DEFAULT_ALERT_SETTINGS);
    vi.mocked(ordersApi.getInternalNotes).mockResolvedValue([]);
    vi.mocked(ordersApi.isCardPayment).mockImplementation(actual.isCardPayment);
    vi.mocked(ordersApi.getSelectableOrderStatuses).mockImplementation(actual.getSelectableOrderStatuses);
    vi.mocked(ordersApi.createRefundIdempotencyKey).mockImplementation(() => `admin-refund-key-${++keySeq}`);
    vi.mocked(ordersApi.getOrderById).mockImplementation(async (id: string) => ({ ...ORDERS[id] }));
  });

  it("batch 3.2: the dashboard sends no amount, the server decides what the refund is worth", async () => {
    await renderAt("ord-a");
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed", refundedAmount: 100 });
    await confirmRefund();
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1));
    expect(vi.mocked(ordersApi.refundOrder).mock.calls[0][1]).toBeUndefined();
  });

  it("A ambiguous -> B: B has no notice and no key from A; B uses its own key", async () => {
    await renderAt("ord-a");
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "ambiguous" });
    await confirmRefund();
    expect(await screen.findByTestId("refund-outcome")).toHaveAttribute("data-tone", "warning");

    await navigateTo("ord-b");
    expect(screen.queryByTestId("refund-outcome")).not.toBeInTheDocument();

    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed", refundedAmount: 150 });
    await confirmRefund();
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(2));
    expect(keysUsed()).toEqual([
      ["ord-a", "admin-refund-key-1"],
      ["ord-b", "admin-refund-key-2"],
    ]);
  });

  it("back on A: nothing is resent automatically; a manual retry reuses A’s original key", async () => {
    await renderAt("ord-a");
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "ambiguous" });
    await confirmRefund();
    await screen.findByTestId("refund-outcome");

    await navigateTo("ord-b");
    await navigateTo("ord-a");
    // navigation alone never sends a refund, and A's old notice is gone too
    expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("refund-outcome")).not.toBeInTheDocument();

    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed", replayed: true });
    await confirmRefund();
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(2));
    expect(keysUsed()).toEqual([
      ["ord-a", "admin-refund-key-1"],
      ["ord-a", "admin-refund-key-1"],
    ]);
  });

  it("same-order retry after an ambiguous result keeps the original key", async () => {
    await renderAt("ord-a");
    vi.mocked(ordersApi.refundOrder)
      .mockResolvedValueOnce({ kind: "unknown" })
      .mockResolvedValueOnce({ kind: "in_progress" });
    await confirmRefund();
    await screen.findByTestId("refund-outcome");
    await confirmRefund();
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(2));
    expect(keysUsed().map((k) => k[1])).toEqual(["admin-refund-key-1", "admin-refund-key-1"]);
  });

  it("repeated clicks send one request, also when the admin switches order while it runs", async () => {
    await renderAt("ord-a");
    let finish: (v: ordersApi.RefundOutcome) => void = () => undefined;
    vi.mocked(ordersApi.refundOrder).mockImplementationOnce(() => new Promise((r) => (finish = r)));
    fireEvent.click(screen.getByRole("button", { name: REFUND_BUTTON }));
    const confirm = await screen.findByRole("button", { name: CONFIRM_BUTTON });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1));

    // move to B while A's request is still running; B cannot start a second request meanwhile
    await navigateTo("ord-b");
    fireEvent.click(screen.getByRole("button", { name: REFUND_BUTTON }));
    expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1);

    const loadsBefore = vi.mocked(ordersApi.getOrderById).mock.calls.length;
    await act(async () => finish({ kind: "ambiguous" }));
    // A's answer is reported as A's, and B's page is left alone (no notice, no reload of A)
    expect(toast.showError).toHaveBeenCalledWith(expect.stringContaining("#A100"));
    expect(screen.queryByTestId("refund-outcome")).not.toBeInTheDocument();
    expect(screen.getByText("طلب #B200")).toBeInTheDocument();
    expect(vi.mocked(ordersApi.getOrderById).mock.calls.length).toBe(loadsBefore);
    expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1);
  });

  it("REFUND_KEY_REUSED: clear error, order reloaded, no silent retry, next attempt uses a new key", async () => {
    await renderAt("ord-a");
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "key_reused", httpStatus: 409 });
    const loadsBefore = vi.mocked(ordersApi.getOrderById).mock.calls.length;
    await confirmRefund();
    const box = await screen.findByTestId("refund-outcome");
    expect(box).toHaveAttribute("data-tone", "error");
    expect(box.textContent).toMatch(/يتعارض مع طلب سابق/);
    await waitFor(() => expect(vi.mocked(ordersApi.getOrderById).mock.calls.length).toBe(loadsBefore + 1));
    expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1);
    expect(toast.showSuccess).not.toHaveBeenCalled();

    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed" });
    await confirmRefund();
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(2));
    expect(keysUsed().map((k) => k[1])).toEqual(["admin-refund-key-1", "admin-refund-key-2"]);
  });

  it("while the next order is still loading, the Refund action cannot refund the previous one", async () => {
    await renderAt("ord-a");
    let release: (o: ordersApi.Order) => void = () => undefined;
    vi.mocked(ordersApi.getOrderById).mockImplementationOnce(() => new Promise((r) => (release = r)));
    goTo("ord-b");
    // A is still on screen while B loads; a refund now must not go out for A under B's URL
    const button = screen.queryByRole("button", { name: REFUND_BUTTON });
    if (button) {
      fireEvent.click(button);
      const confirm = screen.queryByRole("button", { name: CONFIRM_BUTTON });
      if (confirm) fireEvent.click(confirm);
    }
    expect(ordersApi.refundOrder).not.toHaveBeenCalled();
    await act(async () => release({ ...ORDERS["ord-b"] }));
    await screen.findByText("طلب #B200");
  });
});
