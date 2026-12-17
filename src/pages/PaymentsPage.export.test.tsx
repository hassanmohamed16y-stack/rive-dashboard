import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { BrowserRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PaymentsPage from "./PaymentsPage";
import { ToastProvider } from "../components/Toast";
import * as ordersApi from "../api/ordersApi";
import * as exportApi from "../api/exportApi";

vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "full_admin", hasPermission: () => true }),
}));
vi.mock("../api/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("../api/ordersApi")>("../api/ordersApi");
  return { ...actual, getOrders: vi.fn() };
});
// The real parameter builder runs; only the network call is replaced.
vi.mock("../api/exportApi", async () => {
  const actual = await vi.importActual<typeof import("../api/exportApi")>("../api/exportApi");
  return { ...actual, exportOrderPayments: vi.fn() };
});

const orders: ordersApi.GetOrdersResponse = {
  orders: [
    {
      id: "ord-1",
      orderNumber: "ORD-1",
      customer: { name: "أحمد", email: "a@example.com" },
      items: [],
      subtotal: 100,
      totalAmount: 120,
      currency: "EGP",
      status: "delivered",
      paymentStatus: "paid",
      paymobTransactionId: "tx1",
      createdAt: "2026-03-01T10:00:00Z",
    },
  ],
  totalCount: 1,
  page: 1,
  totalPages: 1,
  isFallback: false,
};

const renderPage = () =>
  render(
    <ToastProvider>
      <BrowserRouter>
        <PaymentsPage />
      </BrowserRouter>
    </ToastProvider>,
  );

const loaded = async () => {
  await screen.findByText("ORD-1");
};

describe("PaymentsPage server export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(ordersApi.getOrders).mockResolvedValue(orders);
    window.URL.createObjectURL = vi.fn().mockReturnValue("blob:x");
    window.URL.revokeObjectURL = vi.fn();
  });

  it("with no filter it sends no filter parameter (the current behaviour)", async () => {
    vi.mocked(exportApi.exportOrderPayments).mockResolvedValue(undefined);
    renderPage();
    await loaded();
    fireEvent.click(screen.getByTitle("تصدير CSV"));
    await waitFor(() => expect(exportApi.exportOrderPayments).toHaveBeenCalledTimes(1));
    expect(exportApi.exportOrderPayments).toHaveBeenCalledWith({}, "csv");
  });

  it.each([
    ["تم الدفع", "paid", "PAID"],
    ["معلّق", "pending", "PENDING"],
    ["مسترجع", "refunded", "REFUNDED"],
  ])('filter "%s" is sent as paymentStatus=%s -> %s, never as "status"', async (_label, value, expected) => {
    vi.mocked(exportApi.exportOrderPayments).mockResolvedValue(undefined);
    renderPage();
    await loaded();
    fireEvent.change(screen.getByDisplayValue("جميع حالات الدفع"), { target: { value } });
    fireEvent.click(screen.getByTitle("تصدير CSV"));
    await waitFor(() => expect(exportApi.exportOrderPayments).toHaveBeenCalledTimes(1));
    const [params, format] = vi.mocked(exportApi.exportOrderPayments).mock.calls[0];
    expect(params).toEqual({ paymentStatus: expected });
    expect(Object.keys(params as object)).not.toContain("status");
    expect(format).toBe("csv");
    expect(exportApi.BACKEND_PAYMENT_STATUSES).toContain(expected);
  });

  it.each([
    ["CSV", "تصدير CSV"],
    ["XLSX", "تصدير XLSX"],
  ])("%s: a server failure shows the error; no local export, no success message", async (_f, title) => {
    vi.mocked(exportApi.exportOrderPayments).mockRejectedValue(new Error("payments export refused"));
    renderPage();
    await loaded();
    const button = screen.queryByTitle(title);
    expect(button, `button "${title}"`).not.toBeNull();
    fireEvent.click(button!);
    expect(await screen.findByText("payments export refused")).toBeInTheDocument();
    expect(screen.queryByText(/تم تصدير تقرير المدفوعات/)).not.toBeInTheDocument();
    expect(window.URL.createObjectURL).not.toHaveBeenCalled();
  });
});
