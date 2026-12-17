import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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
vi.mock("../components/Toast", () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

const order: ordersApi.Order = {
  id: "ord-1",
  orderNumber: "#1",
  customer: { name: "أحمد", email: "a@example.com", phone: "01000000000" },
  shippingAddress: { street: "ش", city: "القاهرة", country: "مصر" },
  items: [{ id: "i1", name: "قميص", price: 500, quantity: 1, sku: "S" }],
  status: "pending",
  paymentStatus: "pending",
  paymentMethod: "cod",
  codFee: 0,
  totalAmount: 500,
  currency: "EGP",
  createdAt: "2026-03-01T10:00:00Z",
  updatedAt: "2026-03-01T10:00:00Z",
  history: [],
};

describe("P3-8-2c-A-02: the status-change note is not silently dropped", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(settingsApi.getStoreSettings).mockResolvedValue({ storeName: "متجر" });
    vi.mocked(alertsApi.getAlertSettings).mockResolvedValue(alertsApi.DEFAULT_ALERT_SETTINGS);
    vi.mocked(ordersApi.getSelectableOrderStatuses).mockReturnValue([
      { value: "pending", label: "pending" },
      { value: "processing", label: "processing" },
    ]);
    vi.mocked(ordersApi.getInternalNotes).mockResolvedValue([]);
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(order);
    vi.mocked(ordersApi.updateOrderStatus).mockResolvedValue({ ...order, status: "processing" });
    vi.mocked(ordersApi.createInternalNote).mockResolvedValue(undefined as never);
  });

  function renderPage() {
    return render(
      <MemoryRouter initialEntries={["/dashboard/orders/ord-1"]}>
        <Routes>
          <Route path="/dashboard/orders/:id" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("saves the note as an internal note of the order after the status changes", async () => {
    const { container } = renderPage();
    const select = (await screen.findByDisplayValue("pending")) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "processing" } });
    const noteBox = container.querySelectorAll("textarea");
    const statusNote = noteBox[noteBox.length - 1] as HTMLTextAreaElement;
    fireEvent.change(statusNote, { target: { value: "تم الاتفاق مع العميل" } });
    fireEvent.submit(select.closest("form")!);
    await waitFor(() => expect(ordersApi.updateOrderStatus).toHaveBeenCalledWith("ord-1", "processing"));
    await waitFor(() =>
      expect(ordersApi.createInternalNote).toHaveBeenCalledWith(
        "order",
        "ord-1",
        expect.stringContaining("تم الاتفاق مع العميل"),
      ),
    );
  });

  it("no note, no internal note", async () => {
    renderPage();
    const select = (await screen.findByDisplayValue("pending")) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "processing" } });
    fireEvent.submit(select.closest("form")!);
    await waitFor(() => expect(ordersApi.updateOrderStatus).toHaveBeenCalled());
    expect(ordersApi.createInternalNote).not.toHaveBeenCalled();
  });
});
