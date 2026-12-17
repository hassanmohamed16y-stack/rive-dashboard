/**
 * P2d-16: net profit subtracts the expenses total the server computes over ALL expenses
 * (GET /admin/expenses/total), not the sum of however many rows the page managed to fetch.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PaymentsPage from "./PaymentsPage";
import { ToastProvider } from "../components/Toast";
import * as ordersApi from "../api/ordersApi";
import * as expensesApi from "../api/expensesApi";

vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "full_admin", hasPermission: () => true }),
}));
vi.mock("../api/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("../api/ordersApi")>("../api/ordersApi");
  return { ...actual, getOrders: vi.fn() };
});
vi.mock("../api/expensesApi", () => ({
  getExpenses: vi.fn(),
  getExpensesTotal: vi.fn(),
}));

const render_ = () =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <PaymentsPage />
      </MemoryRouter>
    </ToastProvider>,
  );

describe("P2d-16 PaymentsPage expenses total comes from the server", () => {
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
    // the page only ever fetched this one row (100), the database holds 5 000 across 12 rows
    vi.mocked(expensesApi.getExpenses).mockResolvedValue({
      data: [{ id: "e1", title: "إيجار", category: "RENT", amount: 100, date: "2026-12-01" }],
      meta: { page: 1, limit: 100, total: 12, totalPages: 1 },
    } as never);
    vi.mocked(expensesApi.getExpensesTotal).mockResolvedValue({ totalAmount: 5000, totalExpensesCount: 12 });
  });

  it("shows the server total and count, not the fetched rows", async () => {
    render_();
    await screen.findByText("المدفوعات وصافي الربح والمصروفات");
    fireEvent.click(screen.getByRole("button", { name: /صافي الربح/ }));
    await waitFor(() => expect(screen.getAllByText(/-5[,٬]?000|-٥[,٬]?٠٠٠/).length).toBeGreaterThan(0));
    expect(screen.getByText(/12 بند مصاريف/)).toBeInTheDocument();
  });

  it("falls back to the fetched rows when the endpoint is unavailable (older backend)", async () => {
    vi.mocked(expensesApi.getExpensesTotal).mockRejectedValue(new Error("404"));
    render_();
    await screen.findByText("المدفوعات وصافي الربح والمصروفات");
    fireEvent.click(screen.getByRole("button", { name: /صافي الربح/ }));
    await waitFor(() => expect(screen.getByText(/1 بند مصاريف/)).toBeInTheDocument());
  });
});
