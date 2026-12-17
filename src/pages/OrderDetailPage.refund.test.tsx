/**
 * ADM-01 / BL-01: what the order page shows after a refund, and which refund controls it offers.
 * The API module is mocked; the refund outcome classification itself is tested in ordersApi.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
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

const REFUND_BUTTON = "استرجاع المبلغ";
const CONFIRM_BUTTON = "تأكيد الاسترجاع";

const cardOrder: ordersApi.Order = {
  id: "ord-card-1",
  orderNumber: "#2001",
  customer: { name: "Sara", email: "sara@example.com", phone: "01000000001" },
  shippingAddress: { street: "St", city: "Cairo", country: "EG" },
  items: [{ id: "i1", name: "Dress", price: 150, quantity: 1, sku: "S1" }],
  status: "paid" as ordersApi.OrderStatus,
  paymentStatus: "paid",
  paymentMethod: "ONLINE",
  totalAmount: 150,
  currency: "EGP",
  createdAt: "2026-11-01T10:00:00Z",
  updatedAt: "2026-11-01T10:00:00Z",
  history: [],
};
const refundedCardOrder = {
  ...cardOrder,
  status: "refunded" as ordersApi.OrderStatus,
  paymentStatus: "refunded" as const,
};

async function renderPage(order: ordersApi.Order = cardOrder) {
  vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(order);
  render(
    <MemoryRouter initialEntries={[`/dashboard/orders/${order.id}`]}>
      <Routes>
        <Route path="/dashboard/orders/:id" element={<OrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText(`طلب ${order.orderNumber}`);
}

async function confirmRefund() {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(REFUND_BUTTON) }));
  fireEvent.click(await screen.findByRole("button", { name: CONFIRM_BUTTON }));
}

const notice = () => screen.findByTestId("refund-outcome");

describe("OrderDetailPage refunds (ADM-01, BL-01)", () => {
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
  });

  it("a confirmed refund is shown as success and the order is reloaded from the server", async () => {
    await renderPage();
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({
      kind: "confirmed",
      refundId: "rf-1",
      refundedAmount: 150,
    });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(refundedCardOrder);
    await confirmRefund();
    const box = await notice();
    expect(box).toHaveAttribute("data-tone", "success");
    expect(box.textContent).toMatch(/150/);
    expect(toast.showSuccess).toHaveBeenCalledTimes(1);
    expect(toast.showError).not.toHaveBeenCalled();
    await waitFor(() => expect(ordersApi.getOrderById).toHaveBeenCalledTimes(2));
    expect(ordersApi.refundOrder).toHaveBeenCalledWith("ord-card-1", undefined, "admin-refund-key-1");
  });

  it.each([
    ["unknown", /لوحة Paymob/],
    ["in_progress", /قيد التنفيذ/],
    ["ambiguous", /تحقق من حالته/],
  ] as const)("a %s outcome is a warning, never a success", async (kind, text) => {
    await renderPage();
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(cardOrder);
    await confirmRefund();
    const box = await notice();
    expect(box).toHaveAttribute("data-tone", "warning");
    expect(box.textContent).toMatch(text);
    expect(toast.showSuccess).not.toHaveBeenCalled();
  });

  it("a refund Paymob refused is a clear failure (no money returned)", async () => {
    await renderPage();
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({
      kind: "failed",
      message: "Failed to process refund with Paymob",
    });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(cardOrder);
    await confirmRefund();
    const box = await notice();
    expect(box).toHaveAttribute("data-tone", "error");
    expect(box.textContent).toMatch(/لم يُرد أي مبلغ/);
    expect(toast.showSuccess).not.toHaveBeenCalled();
  });

  it("after a timeout nothing is resent automatically; a manual retry reuses the same Idempotency-Key", async () => {
    await renderPage();
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "ambiguous" });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(cardOrder);
    await confirmRefund();
    await notice();
    await waitFor(() => expect(ordersApi.getOrderById).toHaveBeenCalledTimes(2));
    expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1);

    // the admin decides to try again: the backend sees the same key and never calls Paymob twice
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed", replayed: true, refundedAmount: 150 });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(refundedCardOrder);
    await confirmRefund();
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(2));
    expect(vi.mocked(ordersApi.refundOrder).mock.calls.map((c) => c[2])).toEqual([
      "admin-refund-key-1",
      "admin-refund-key-1",
    ]);
  });

  it("F-08: without secure randomness nothing is sent and the admin is told why", async () => {
    await renderPage();
    vi.mocked(ordersApi.createRefundIdempotencyKey).mockImplementation(() => {
      throw new Error("Secure randomness is not available in this browser");
    });
    await confirmRefund();
    await waitFor(() => expect(toast.showError).toHaveBeenCalledTimes(1));
    expect(toast.showError.mock.calls[0][0]).toMatch(/عشوائية آمنة|secure random/i);
    expect(ordersApi.refundOrder).not.toHaveBeenCalled();
    // the page is usable again: a later click with working randomness sends one refund
    vi.mocked(ordersApi.createRefundIdempotencyKey).mockImplementation(() => "admin-refund-key-ok");
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({
      kind: "confirmed",
      refundId: "rf-9",
      refundedAmount: 150,
    });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(refundedCardOrder);
    fireEvent.click(await screen.findByRole("button", { name: CONFIRM_BUTTON }));
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1));
    expect(ordersApi.refundOrder).toHaveBeenCalledWith("ord-card-1", undefined, "admin-refund-key-ok");
  });

  it("after a definitive outcome the next refund uses a new key", async () => {
    await renderPage();
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "failed" });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(cardOrder);
    await confirmRefund();
    await notice();
    vi.mocked(ordersApi.refundOrder).mockResolvedValueOnce({ kind: "confirmed" });
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(refundedCardOrder);
    await confirmRefund();
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(2));
    expect(vi.mocked(ordersApi.refundOrder).mock.calls.map((c) => c[2])).toEqual([
      "admin-refund-key-1",
      "admin-refund-key-2",
    ]);
  });

  it("repeated clicks while a refund is running send one request", async () => {
    await renderPage();
    let finish: (v: ordersApi.RefundOutcome) => void = () => undefined;
    vi.mocked(ordersApi.refundOrder).mockImplementationOnce(() => new Promise((r) => (finish = r)));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REFUND_BUTTON) }));
    const confirm = await screen.findByRole("button", { name: CONFIRM_BUTTON });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1));
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(refundedCardOrder);
    finish({ kind: "confirmed" });
    await notice();
    expect(ordersApi.refundOrder).toHaveBeenCalledTimes(1);
  });

  it('BL-01: a card order offers the Refund action but no "refunded" status option', async () => {
    await renderPage();
    expect(screen.getByRole("button", { name: new RegExp(REFUND_BUTTON) })).toBeInTheDocument();
    const select = screen.getAllByRole("combobox").find((el) => within(el).queryAllByRole("option").length > 0)!;
    const values = within(select)
      .getAllByRole("option")
      .map((o) => o.getAttribute("value"));
    expect(values).not.toContain("refunded");
  });

  it('BL-01: a paid cash-on-delivery order has no Paymob Refund button; "refunded" is a status option', async () => {
    await renderPage({
      ...cardOrder,
      id: "ord-cod-9",
      orderNumber: "#2009",
      paymentMethod: "COD",
      status: "delivered",
    });
    expect(screen.queryByRole("button", { name: new RegExp(REFUND_BUTTON) })).not.toBeInTheDocument();
    const select = screen.getAllByRole("combobox").find((el) => within(el).queryAllByRole("option").length > 0)!;
    const values = within(select)
      .getAllByRole("option")
      .map((o) => o.getAttribute("value"));
    expect(values).toContain("refunded");
  });
});

describe("refund confirmation wording (A3, UNCONFIRMED against the real provider)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const actual = await vi.importActual<typeof ordersApi>("../api/ordersApi");
    vi.mocked(settingsApi.getStoreSettings).mockResolvedValue({ storeName: "RIVE" });
    vi.mocked(alertsApi.getAlertSettings).mockResolvedValue(alertsApi.DEFAULT_ALERT_SETTINGS);
    vi.mocked(ordersApi.getInternalNotes).mockResolvedValue([]);
    vi.mocked(ordersApi.isCardPayment).mockImplementation(actual.isCardPayment);
    vi.mocked(ordersApi.getSelectableOrderStatuses).mockImplementation(actual.getSelectableOrderStatuses);
  });

  it("a full refund still names the order total", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REFUND_BUTTON) }));
    expect(await screen.findByText(/المبلغ الإجمالي \(150 EGP\)/)).toBeTruthy();
  });

  it("a return-based refund does not promise the order total", async () => {
    await renderPage({
      ...cardOrder,
      refundEligibility: { allowed: true, code: null, returnId: "ret-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REFUND_BUTTON) }));
    expect(await screen.findByText(/قد يكون أقل من إجمالي الطلب/)).toBeTruthy();
    expect(screen.queryByText(/المبلغ الإجمالي \(150 EGP\)/)).toBeNull();
  });
});
