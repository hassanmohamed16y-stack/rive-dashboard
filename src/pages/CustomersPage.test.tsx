import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CustomersPage from "./CustomersPage";
import CustomerDetailPage from "./CustomerDetailPage";
import * as customersApi from "../api/customersApi";
import { ToastProvider } from "../components/Toast";
import { RoleProvider } from "../context/RoleContext";

vi.mock("../api/customersApi");

const mockCustomerSummary: customersApi.CustomerSummary = {
  id: "cust-1",
  name: "Kareem Ahmed",
  email: "kareem@example.com",
  phone: "01099998888",
  orders: [
    {
      id: "ord-101",
      orderNumber: "ORD-101",
      status: "pending",
      totalAmount: 500,
      currency: "ج.م",
      createdAt: "2023-03-01T10:00:00.000Z",
      customer: {
        name: "Kareem Ahmed",
        email: "kareem@example.com",
        phone: "01099998888",
      },
      items: [],
    },
  ],
  totalOrdersCount: 1,
  totalSpent: 500,
  currency: "ج.م",
  firstOrderDate: "2023-03-01T10:00:00.000Z",
  lastOrderDate: "2023-03-01T10:00:00.000Z",
  category: {
    key: "regular",
    label: "عميل منتظم",
    badgeBg: "bg-blue-100",
    textColor: "text-blue-800",
    borderColor: "border-blue-300",
    iconName: "UserCheck",
  },
};

describe("Customers pages integration tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("CustomersPage", () => {
    it("fetches and displays customers list", async () => {
      vi.mocked(customersApi.getCustomersList).mockResolvedValueOnce([mockCustomerSummary]);

      render(
        <ToastProvider>
          <RoleProvider>
            <MemoryRouter>
              <CustomersPage />
            </MemoryRouter>
          </RoleProvider>
        </ToastProvider>,
      );

      expect(screen.getByText("جاري تحميل البيانات...")).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getByText("Kareem Ahmed")).toBeInTheDocument();
      });

      expect(screen.getByText("kareem@example.com")).toBeInTheDocument();
      expect(screen.getByText("500 ج.م")).toBeInTheDocument();
    });
  });

  describe("CustomerDetailPage", () => {
    it("fetches customer details by email parameter and displays info", async () => {
      vi.mocked(customersApi.getCustomerByEmail).mockResolvedValueOnce(mockCustomerSummary);

      render(
        <ToastProvider>
          <RoleProvider>
            <MemoryRouter initialEntries={["/dashboard/customers/kareem%40example.com"]}>
              <Routes>
                <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
              </Routes>
            </MemoryRouter>
          </RoleProvider>
        </ToastProvider>,
      );

      expect(screen.getByText("جاري تحميل ملف العميل...")).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getAllByText("Kareem Ahmed").length).toBeGreaterThan(0);
      });

      expect(screen.getAllByText("ka***@example.com").length).toBeGreaterThan(0);
      expect(screen.getAllByText("500 ج.م").length).toBeGreaterThan(0);
      expect(screen.getByText("ORD-101")).toBeInTheDocument();
    });

    it("shows error UI when customer is not found", async () => {
      vi.mocked(customersApi.getCustomerByEmail).mockRejectedValueOnce(new Error("Customer not found"));

      render(
        <ToastProvider>
          <RoleProvider>
            <MemoryRouter initialEntries={["/dashboard/customers/notfound%40example.com"]}>
              <Routes>
                <Route path="/dashboard/customers/:email" element={<CustomerDetailPage />} />
              </Routes>
            </MemoryRouter>
          </RoleProvider>
        </ToastProvider>,
      );

      await waitFor(() => {
        expect(screen.getByText("العميل غير موجود")).toBeInTheDocument();
      });
    });
  });
});
