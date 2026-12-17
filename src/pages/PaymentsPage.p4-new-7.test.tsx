/** P4-NEW-7: the payments page reads expenses only for a role with expenses.view. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PaymentsPage from "./PaymentsPage";
import { ToastProvider } from "../components/Toast";
import * as ordersApi from "../api/ordersApi";
import * as expensesApi from "../api/expensesApi";

const perms = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "none", hasPermission: (k: string) => perms.current.includes(k) }),
}));
vi.mock("../api/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("../api/ordersApi")>("../api/ordersApi");
  return { ...actual, getOrders: vi.fn(), getPaymentsSummary: vi.fn() };
});
vi.mock("../api/expensesApi", () => ({ getExpenses: vi.fn(), getExpensesTotal: vi.fn() }));

const renderPage = () =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <PaymentsPage />
      </MemoryRouter>
    </ToastProvider>,
  );

describe("PaymentsPage background calls (P4-NEW-7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(ordersApi.getOrders).mockResolvedValue({
      orders: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      isFallback: false,
    });
    vi.mocked(ordersApi.getPaymentsSummary).mockRejectedValue(new Error("n/a"));
    vi.mocked(expensesApi.getExpenses).mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
    } as never);
    vi.mocked(expensesApi.getExpensesTotal).mockResolvedValue({ totalAmount: 0, totalExpensesCount: 0 });
  });

  it("without expenses.view it does not read expenses", async () => {
    perms.current = ["orders.view"];
    renderPage();
    await screen.findByText("المدفوعات وصافي الربح والمصروفات");
    await waitFor(() => expect(ordersApi.getOrders).toHaveBeenCalled());
    expect(expensesApi.getExpenses).not.toHaveBeenCalled();
    expect(expensesApi.getExpensesTotal).not.toHaveBeenCalled();
  });

  it("with expenses.view it reads them, as before", async () => {
    perms.current = ["orders.view", "expenses.view"];
    renderPage();
    await screen.findByText("المدفوعات وصافي الربح والمصروفات");
    await waitFor(() => expect(expensesApi.getExpenses).toHaveBeenCalled());
    expect(expensesApi.getExpensesTotal).toHaveBeenCalled();
  });
});
