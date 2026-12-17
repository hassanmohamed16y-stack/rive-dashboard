/** D1: the dashboard cards open the orders list for the same Cairo days through the URL. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { OrdersPage } from "./OrdersPage";
import * as ordersApi from "../api/ordersApi";

vi.mock("../api/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("../api/ordersApi")>("../api/ordersApi");
  return { ...actual, getOrders: vi.fn() };
});
vi.mock("../context/RoleContext", () => ({ useRole: () => ({ currentRole: "x", hasPermission: () => false }) }));
vi.mock("../components/Toast", () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }) }));
vi.mock("../context/OrdersNotificationContext", () => ({
  useOrdersNotification: () => ({ markOrdersAsSeen: vi.fn() }),
}));

const START = "2026-12-09T22:00:00.000Z";
const END = "2026-12-16T21:59:59.999Z";

describe("OrdersPage period filter from the URL", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ordersApi.getOrders).mockResolvedValue({
      orders: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      isFallback: false,
    });
  });

  it("passes startDate, endDate and status to the API, and the chip clears the dates", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          `/dashboard/orders?status=cancelled&startDate=${encodeURIComponent(START)}&endDate=${encodeURIComponent(END)}`,
        ]}
      >
        <OrdersPage />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(ordersApi.getOrders).toHaveBeenCalledWith(
        expect.objectContaining({ status: "cancelled", startDate: START, endDate: END }),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: /Clear filter|إزالة التصفية/ }));
    await waitFor(() => expect(screen.queryByTestId("orders-period-filter")).toBeNull());
    await waitFor(() =>
      expect(ordersApi.getOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ startDate: undefined, endDate: undefined }),
      ),
    );
  });

  it("without parameters nothing changes", async () => {
    render(
      <MemoryRouter>
        <OrdersPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(ordersApi.getOrders).toHaveBeenCalled());
    expect(screen.queryByTestId("orders-period-filter")).toBeNull();
    expect(ordersApi.getOrders).toHaveBeenCalledWith(expect.objectContaining({ status: "all", startDate: undefined }));
  });
});
