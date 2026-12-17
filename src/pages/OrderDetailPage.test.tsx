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
  useRole: () => ({
    currentRole: "full_admin",
    hasPermission: () => true,
  }),
}));
vi.mock("../components/Toast", () => ({
  useToast: () => ({
    showSuccess: vi.fn(),
    showError: vi.fn(),
  }),
}));

const mockOrder: ordersApi.Order = {
  id: "ord-cod-123",
  orderNumber: "#1050",
  customer: { name: "أحمد علي", email: "ahmed@example.com", phone: "01000000000" },
  shippingAddress: { street: "شارع النيل", city: "القاهرة", country: "مصر" },
  items: [{ id: "item-1", name: "قميص حرير", price: 500, quantity: 1, sku: "SKU-1" }],
  status: "shipped",
  paymentStatus: "pending",
  paymentMethod: "cod",
  codFee: 25,
  totalAmount: 525,
  currency: "EGP",
  createdAt: "2026-03-01T10:00:00Z",
  updatedAt: "2026-03-01T10:00:00Z",
  history: [],
};

describe("OrderDetailPage COD Support", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(settingsApi.getStoreSettings).mockResolvedValue({ storeName: "متجر ريف" });
    vi.mocked(alertsApi.getAlertSettings).mockResolvedValue(alertsApi.DEFAULT_ALERT_SETTINGS);
    vi.mocked(ordersApi.getSelectableOrderStatuses).mockReturnValue([{ value: "pending", label: "pending" }]);
    vi.mocked(ordersApi.getInternalNotes).mockResolvedValue([]);
  });

  const renderComponent = (orderId = "ord-cod-123") => {
    return render(
      <MemoryRouter initialEntries={[`/dashboard/orders/${orderId}`]}>
        <Routes>
          <Route path="/dashboard/orders/:id" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('renders "تم التحصيل" button for COD order with SHIPPED status and pending payment', async () => {
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(mockOrder);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("طلب #1050")).toBeInTheDocument();
    });

    expect(screen.getByText("تم التحصيل")).toBeInTheDocument();
    expect(screen.getByText("الدفع عند الاستلام")).toBeInTheDocument();
    expect(screen.getByText("25 EGP")).toBeInTheDocument();
  });

  it('does NOT render "تم التحصيل" button if paymentStatus is PAID', async () => {
    const paidCodOrder: ordersApi.Order = {
      ...mockOrder,
      paymentStatus: "paid",
    };
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(paidCodOrder);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("طلب #1050")).toBeInTheDocument();
    });

    expect(screen.queryByText("تم التحصيل")).not.toBeInTheDocument();
  });

  it('does NOT render "تم التحصيل" button if order status is PENDING or PROCESSING', async () => {
    const processingCodOrder: ordersApi.Order = {
      ...mockOrder,
      status: "processing",
    };
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(processingCodOrder);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("طلب #1050")).toBeInTheDocument();
    });

    expect(screen.queryByText("تم التحصيل")).not.toBeInTheDocument();
  });

  it('calls markCodCollected when "تم التحصيل" button is clicked and updates paymentStatus', async () => {
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(mockOrder);
    const updatedOrder: ordersApi.Order = {
      ...mockOrder,
      paymentStatus: "paid",
    };
    vi.mocked(ordersApi.markCodCollected).mockResolvedValueOnce(updatedOrder);

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("تم التحصيل")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("تم التحصيل"));

    expect(ordersApi.markCodCollected).toHaveBeenCalledWith("ord-cod-123");

    await waitFor(() => {
      expect(screen.queryByText("تم التحصيل")).not.toBeInTheDocument();
    });
  });

  it("deletes the order after typing the confirmation word, then goes back to the list", async () => {
    vi.mocked(ordersApi.getOrderById).mockResolvedValueOnce(mockOrder);
    vi.mocked(ordersApi.deleteOrder).mockResolvedValueOnce();

    render(
      <MemoryRouter initialEntries={["/dashboard/orders/ord-cod-123"]}>
        <Routes>
          <Route path="/dashboard/orders/:id" element={<OrderDetailPage />} />
          <Route path="/dashboard/orders" element={<div>قائمة الطلبات</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "حذف الطلب" }));

    const confirm = screen.getByRole("button", { name: "حذف نهائي" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText(/حذف/), { target: { value: "حذف" } });
    fireEvent.click(confirm);

    await waitFor(() => expect(ordersApi.deleteOrder).toHaveBeenCalledWith("ord-cod-123"));
    expect(await screen.findByText("قائمة الطلبات")).toBeInTheDocument();
  });
});
