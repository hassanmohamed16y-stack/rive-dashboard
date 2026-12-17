import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ExpensesPage } from "./ExpensesPage";
import { RoleProvider } from "../context/RoleContext";
import { ToastProvider } from "../components/Toast";
import * as expensesApi from "../api/expensesApi";
import * as suppliersApi from "../api/suppliersApi";
import { signInAs } from "../test/session";

vi.mock("../api/expensesApi");
vi.mock("../api/suppliersApi");

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <RoleProvider>
      <ToastProvider>{ui}</ToastProvider>
    </RoleProvider>,
  );
};

describe("ExpensesPage", () => {
  beforeEach(() => {
    signInAs(); // Phase 4D: the server profile decides (full_admin here)
    vi.clearAllMocks();

    vi.spyOn(suppliersApi, "getSuppliers").mockResolvedValue({
      data: [
        {
          id: "sup-1",
          name: "المتحدة للأدوات المكتبية",
          createdAt: "2025-01-01T00:00:00Z",
          updatedAt: "2025-01-01T00:00:00Z",
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
  });

  it("renders expenses list and monthly summary card", async () => {
    vi.spyOn(expensesApi, "getMonthlyExpenseTotal").mockResolvedValue({
      year: 2025,
      month: 5,
      totalAmount: 1500.5,
      totalExpensesCount: 2,
    });

    vi.spyOn(expensesApi, "getExpenses").mockResolvedValue({
      data: [
        {
          id: "exp-1",
          title: "شراء أدوات ورقية",
          category: "Office",
          amount: "500.00",
          date: "2025-05-01T10:00:00.000Z",
          supplier: { id: "sup-1", name: "المتحدة للأدوات المكتبية" },
          createdAt: "2025-05-01T10:00:00.000Z",
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    });

    renderWithProviders(<ExpensesPage />);

    await waitFor(() => {
      expect(screen.getByText("المصروفات")).toBeInTheDocument();
      expect(screen.getByText("شراء أدوات ورقية")).toBeInTheDocument();
      expect(screen.getAllByText("المتحدة للأدوات المكتبية").length).toBeGreaterThan(0);
      expect(screen.getByText("1500.50")).toBeInTheDocument();
    });
  });

  it("opens add modal and creates a new expense with selected supplier", async () => {
    vi.spyOn(expensesApi, "getMonthlyExpenseTotal").mockResolvedValue({
      year: 2025,
      month: 5,
      totalAmount: 0,
      totalExpensesCount: 0,
    });

    vi.spyOn(expensesApi, "getExpenses").mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });

    vi.spyOn(expensesApi, "createExpense").mockResolvedValueOnce({
      id: "exp-new",
      title: "مصروف صيانة",
      category: "Maintenance",
      amount: "250.00",
      date: "2025-05-10T00:00:00.000Z",
      supplierId: "sup-1",
      createdAt: "2025-05-10T00:00:00.000Z",
    });

    renderWithProviders(<ExpensesPage />);

    await waitFor(() => {
      expect(screen.getByText("إضافة مصروف جديد")).toBeInTheDocument();
    });

    const addButton = screen.getByText("إضافة مصروف جديد");
    fireEvent.click(addButton);

    expect(screen.getByLabelText(/^عنوان المصروف/)).toBeInTheDocument();

    const titleInput = screen.getByLabelText(/^عنوان المصروف/);
    const categoryInput = screen.getByLabelText("التصنيف *");
    const amountInput = screen.getByPlaceholderText("1500.50");

    // Find supplier select within modal
    const modalSelects = screen.getAllByRole("combobox");
    const supplierSelect = modalSelects[modalSelects.length - 1];

    fireEvent.change(titleInput, { target: { value: "مصروف صيانة" } });
    fireEvent.change(categoryInput, { target: { value: "Maintenance" } });
    fireEvent.change(amountInput, { target: { value: "250" } });
    fireEvent.change(supplierSelect, { target: { value: "sup-1" } });

    const submitButton = screen.getByText("إضافة المصروف");
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(expensesApi.createExpense).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "مصروف صيانة",
          category: "Maintenance",
          amount: 250,
          supplierId: "sup-1",
        }),
      );
    });
  });

  it("displays read-only warning for deleted supplier in edit form", async () => {
    vi.spyOn(expensesApi, "getMonthlyExpenseTotal").mockResolvedValue({
      year: 2025,
      month: 5,
      totalAmount: 0,
      totalExpensesCount: 0,
    });

    const mockExpenseWithDeletedSupplier = {
      id: "exp-deleted-sup",
      title: "مصروف أوراق قديم",
      category: "Office",
      amount: "100.00",
      date: "2025-01-01T00:00:00.000Z",
      supplierId: "sup-deleted-99",
      supplier: {
        id: "sup-deleted-99",
        name: "مورد قديم محذوف",
        deletedAt: "2025-02-01T00:00:00.000Z",
      },
      createdAt: "2025-01-01T00:00:00.000Z",
    };

    vi.spyOn(expensesApi, "getExpenses").mockResolvedValue({
      data: [mockExpenseWithDeletedSupplier],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    renderWithProviders(<ExpensesPage />);

    await waitFor(() => {
      expect(screen.getByText("مصروف أوراق قديم")).toBeInTheDocument();
    });

    const editBtn = screen.getByTitle("تعديل المصروف");
    fireEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByText("المورد: مورد قديم محذوف (محذوف)")).toBeInTheDocument();
    });
  });
});
