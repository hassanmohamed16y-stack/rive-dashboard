import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { BrowserRouter } from "react-router-dom";
import PaymentsPage from "./PaymentsPage";
import { ToastProvider } from "../components/Toast";
import * as ordersApi from "../api/ordersApi";

vi.mock("../context/RoleContext", () => ({
  useRole: () => ({ currentRole: "full_admin", hasPermission: () => true }),
}));
vi.mock("../api/ordersApi", async () => {
  const actual = await vi.importActual<typeof import("../api/ordersApi")>("../api/ordersApi");
  return {
    ...actual,
    getOrders: vi.fn(),
    getPaymentsSummary: vi.fn(),
  };
});

const mockOrdersResponse: ordersApi.GetOrdersResponse = {
  orders: [
    {
      id: "ord-1001",
      orderNumber: "ORD-1001",
      customer: { name: "أحمد محمود", email: "ahmed@example.com" },
      items: [],
      subtotal: 100,
      totalAmount: 120,
      currency: "EGP",
      status: "delivered",
      paymentStatus: "paid",
      paymobTransactionId: "paymob_tx_123",
      createdAt: "2026-03-01T10:00:00Z",
    },
    {
      id: "ord-1002",
      orderNumber: "ORD-1002",
      customer: { name: "سارة علي", email: "sara@example.com" },
      items: [],
      subtotal: 200,
      totalAmount: 200,
      currency: "EGP",
      status: "delivered",
      paymentStatus: "paid",
      stripePaymentIntentId: "pi_stripe_456",
      createdAt: "2026-03-02T10:00:00Z",
    },
    {
      id: "ord-1003",
      orderNumber: "ORD-1003",
      customer: { name: "محمد حسن", email: "mmohamed@example.com" },
      items: [],
      subtotal: 300,
      totalAmount: 300,
      currency: "EGP",
      status: "pending",
      paymentStatus: "paid",
      // Paid order missing paymobTransactionId & stripePaymentIntentId
      createdAt: "2026-03-03T10:00:00Z",
    },
    {
      id: "ord-1004",
      orderNumber: "ORD-1004",
      customer: { name: "خالد عمر", email: "khaled@example.com" },
      items: [],
      subtotal: 150,
      totalAmount: 150,
      currency: "EGP",
      status: "pending",
      paymentStatus: "pending",
      createdAt: "2026-03-04T10:00:00Z",
    },
  ],
  totalCount: 4,
  page: 1,
  totalPages: 1,
  isFallback: false,
};

const summary: ordersApi.PaymentsSummary = {
  byStatus: {
    PENDING: { count: 1, totalAmount: "150.00" },
    PAID: { count: 3, totalAmount: "620.00" },
    FAILED: { count: 0, totalAmount: "0.00" },
    REFUNDED: { count: 0, totalAmount: "0.00" },
  },
  paid: { count: 3, totalAmount: "620.00", withTransactionId: 2, withoutTransactionId: 1 },
  generatedAt: "2026-03-05T00:00:00Z",
};

describe("PaymentsPage Reconciliation and Math", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(ordersApi.getOrders).mockResolvedValue(mockOrdersResponse);
    // RIV-REV-021: the totals come from the server (over ALL orders, deliberately more than the 4 rows on screen)
    vi.mocked(ordersApi.getPaymentsSummary).mockResolvedValue(summary);
  });

  const renderComponent = () =>
    render(
      <ToastProvider>
        <BrowserRouter>
          <PaymentsPage />
        </BrowserRouter>
      </ToastProvider>,
    );

  it("renders overview stats correctly after loading orders", async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("المدفوعات وصافي الربح والمصروفات")).toBeInTheDocument();
    });

    // Total paid revenue = 120 + 200 + 300 = 620 EGP (3 paid orders)
    expect(screen.getByText(/620|٦٢٠/)).toBeInTheDocument();
    expect(screen.getByText(/طلبات ناجحة/)).toBeInTheDocument();
  });

  it("correctly categorizes matched vs missing transaction ID orders in reconciliation tab", async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("ORD-1001")).toBeInTheDocument();
    });

    // Switch to reconciliation tab
    const reconciliationTabBtn = screen.getByRole("button", { name: "تسوية المدفوعات" });
    fireEvent.click(reconciliationTabBtn);

    // Matched orders count should be 2 (ord-1001 with paymobTransactionId, ord-1002 with stripePaymentIntentId)
    // Missing transaction ID count should be 1 (ord-1003 paid without transaction ID)
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();

    // Verification of match results in table
    const matchedBadges = screen.getAllByText("مطابق ومؤكد");
    const missingIdBadges = screen.getAllByText("ينقصه المعرف");
    const unpaidBadges = screen.getAllByText("غير مدفوع بعد");

    expect(matchedBadges.length).toBe(2);
    expect(missingIdBadges.length).toBe(1);
    expect(unpaidBadges.length).toBe(1);
  });

  it("RIV-REV-021: totals come from the server summary, not from the rows on the current page", async () => {
    vi.mocked(ordersApi.getPaymentsSummary).mockResolvedValue({
      ...summary,
      paid: { count: 250, totalAmount: "98765.00", withTransactionId: 240, withoutTransactionId: 10 },
    });
    renderComponent();
    await waitFor(() => expect(screen.getByText(/98[,٬. ]?765|٩٨[,٬. ]?٧٦٥/)).toBeInTheDocument());
    expect(screen.getByText(/250/)).toBeInTheDocument();
    // the list is requested one server-side page at a time, never "the first 100"
    expect(ordersApi.getOrders).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 20, paymentStatus: "all" }),
    );
  });

  it("RIV-REV-021: the filter and the page are sent to the server", async () => {
    vi.mocked(ordersApi.getOrders).mockResolvedValue({ ...mockOrdersResponse, totalPages: 3, totalCount: 55 });
    renderComponent();
    await waitFor(() => expect(screen.getByTestId("payments-pagination")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "التالي" }));
    await waitFor(() => expect(ordersApi.getOrders).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "paid" } });
    await waitFor(() =>
      expect(ordersApi.getOrders).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, paymentStatus: "paid" })),
    );
  });

  it("a failed summary request is shown as an error, never as zeros", async () => {
    vi.mocked(ordersApi.getPaymentsSummary).mockRejectedValue(new Error("boom"));
    renderComponent();
    await waitFor(() => expect(screen.getByTestId("payments-summary-error")).toBeInTheDocument());
  });

  it("allows navigating between tabs (Payments, Net Profit, Reconciliation, Expenses)", async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("سجل المدفوعات والعمليات")).toBeInTheDocument();
    });

    // Click Net Profit tab
    fireEvent.click(screen.getByRole("button", { name: "تقرير صافي الربح" }));
    expect(screen.getByText(/تقرير أرباح صافي/)).toBeInTheDocument();

    // Click Expenses tab
    fireEvent.click(screen.getByRole("button", { name: "المصاريف" }));
    expect(screen.getByText(/جدول مصاريف تشغيلية/)).toBeInTheDocument();
  });
});
