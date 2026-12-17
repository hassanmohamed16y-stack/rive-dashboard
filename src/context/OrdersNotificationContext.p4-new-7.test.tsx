/** P4-NEW-7: the new-orders poll runs only for a signed-in role with orders.view (it answered 401/403 before). */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, waitFor } from "@testing-library/react";
import { OrdersNotificationProvider } from "./OrdersNotificationContext";
import * as ordersApi from "../api/ordersApi";

vi.mock("../api/ordersApi", () => ({ getOrders: vi.fn() }));
const perms = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("./RoleContext", () => ({
  useRole: () => ({ hasPermission: (k: string) => perms.current.includes(k) }),
}));

const renderProvider = () =>
  render(
    <OrdersNotificationProvider>
      <p>child</p>
    </OrdersNotificationProvider>,
  );

describe("OrdersNotificationProvider background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(ordersApi.getOrders).mockResolvedValue({ orders: [], totalPages: 1 } as never);
  });

  it("without orders.view (or before sign-in) it never asks for orders", async () => {
    perms.current = [];
    renderProvider();
    await new Promise((r) => setTimeout(r, 30));
    expect(ordersApi.getOrders).not.toHaveBeenCalled();
  });

  it("with orders.view it polls, as before", async () => {
    perms.current = ["orders.view"];
    renderProvider();
    await waitFor(() => expect(ordersApi.getOrders).toHaveBeenCalledTimes(1));
  });
});
