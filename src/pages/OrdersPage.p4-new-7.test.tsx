/** P4-NEW-7: the orders list reads the alert settings only for a role with settings.view. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { OrdersPage } from "./OrdersPage";
import * as ordersApi from "../api/ordersApi";
import * as alertsApi from "../api/alertsApi";

vi.mock("../api/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("../api/ordersApi")>("../api/ordersApi");
  return { ...actual, getOrders: vi.fn() };
});
vi.mock("../api/alertsApi", async () => {
  const actual = await vi.importActual<typeof import("../api/alertsApi")>("../api/alertsApi");
  return { ...actual, getAlertSettings: vi.fn() };
});
const perms = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "none", hasPermission: (k: string) => perms.current.includes(k) }),
}));
vi.mock("../components/Toast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }) }));
vi.mock("../context/OrdersNotificationContext", () => ({
  useOrdersNotification: () => ({ markOrdersAsSeen: vi.fn() }),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <OrdersPage />
    </MemoryRouter>,
  );

describe("OrdersPage background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ordersApi.getOrders).mockResolvedValue({
      orders: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      isFallback: false,
    });
    vi.mocked(alertsApi.getAlertSettings).mockResolvedValue(alertsApi.DEFAULT_ALERT_SETTINGS);
  });

  it("without settings.view it does not read the alert settings", async () => {
    perms.current = ["orders.view"];
    renderPage();
    await waitFor(() => expect(ordersApi.getOrders).toHaveBeenCalled());
    expect(alertsApi.getAlertSettings).not.toHaveBeenCalled();
  });

  it("with settings.view it reads them, as before", async () => {
    perms.current = ["orders.view", "settings.view"];
    renderPage();
    await waitFor(() => expect(alertsApi.getAlertSettings).toHaveBeenCalledTimes(1));
  });
});
