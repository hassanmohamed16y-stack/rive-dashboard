/** P4-NEW-7: the order page asks for the settings only a role with settings.view may read. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import OrderDetailPage from "./OrderDetailPage";
import * as ordersApi from "../api/ordersApi";
import * as settingsApi from "../api/settingsApi";
import * as alertsApi from "../api/alertsApi";

vi.mock("../api/ordersApi");
vi.mock("../api/settingsApi");
vi.mock("../api/alertsApi");
vi.mock("../api/customersApi", () => ({ getCustomerByEmail: vi.fn().mockRejectedValue(new Error("Not found")) }));
const perms = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "none", hasPermission: (k: string) => perms.current.includes(k) }),
}));
vi.mock("../components/Toast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }) }));

const order = {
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
} as unknown as ordersApi.Order;

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/dashboard/orders/ord-1"]}>
      <Routes>
        <Route path="/dashboard/orders/:id" element={<OrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("OrderDetailPage background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(settingsApi.getStoreSettings).mockResolvedValue({ storeName: "متجر" });
    vi.mocked(alertsApi.getAlertSettings).mockResolvedValue(alertsApi.DEFAULT_ALERT_SETTINGS);
    vi.mocked(ordersApi.getSelectableOrderStatuses).mockReturnValue([{ value: "pending", label: "pending" }] as never);
    vi.mocked(ordersApi.getInternalNotes).mockResolvedValue([]);
    vi.mocked(ordersApi.getOrderById).mockResolvedValue(order);
  });

  it("without settings.view it does not read the alert or store settings", async () => {
    perms.current = ["orders.view"];
    renderPage();
    await screen.findByDisplayValue("pending");
    expect(alertsApi.getAlertSettings).not.toHaveBeenCalled();
    expect(settingsApi.getStoreSettings).not.toHaveBeenCalled();
  });

  it("with settings.view it reads both, as before", async () => {
    perms.current = ["orders.view", "settings.view"];
    renderPage();
    await screen.findByDisplayValue("pending");
    expect(alertsApi.getAlertSettings).toHaveBeenCalledTimes(1);
    expect(settingsApi.getStoreSettings).toHaveBeenCalledTimes(1);
  });
});
