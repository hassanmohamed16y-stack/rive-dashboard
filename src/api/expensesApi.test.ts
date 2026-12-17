import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "./apiClient";
import {
  getExpenses,
  createExpense,
  getExpenseById,
  updateExpense,
  deleteExpense,
  getMonthlyExpenseTotal,
} from "./expensesApi";

vi.mock("./apiClient");

describe("expensesApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getExpenses fetches expenses with params and meta", async () => {
    const mockData = {
      data: [
        {
          id: "exp-1",
          title: "Office Stationery",
          category: "Office",
          amount: "150.50",
          date: "2025-05-01T10:00:00.000Z",
          supplier: { id: "sup-1", name: "Paper Corp" },
          createdAt: "2025-05-01T10:00:00.000Z",
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    };

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: mockData });

    const res = await getExpenses({ page: 1, category: "Office" });
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/expenses", {
      params: {
        page: 1,
        limit: 20,
        category: "Office",
        supplierId: undefined,
        startDate: undefined,
        endDate: undefined,
      },
    });

    expect(res.data.length).toBe(1);
    expect(res.data[0].title).toBe("Office Stationery");
    expect(res.meta.total).toBe(1);
  });

  it("createExpense posts new expense payload", async () => {
    const mockExpense = {
      id: "exp-2",
      title: "Packaging Supplies",
      category: "Shipping",
      amount: "500.00",
      date: "2025-05-02T12:00:00.000Z",
      createdAt: "2025-05-02T12:00:00.000Z",
    };

    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { data: mockExpense } });

    const input = {
      title: "Packaging Supplies",
      category: "Shipping",
      amount: 500,
      date: "2025-05-02T12:00:00.000Z",
    };

    const res = await createExpense(input);
    expect(apiClient.post).toHaveBeenCalledWith("/api/v1/admin/expenses", {
      title: "Packaging Supplies",
      category: "Shipping",
      amount: 500,
      date: "2025-05-02T12:00:00.000Z",
      supplierId: undefined,
      notes: undefined,
    });
    expect(res.id).toBe("exp-2");
  });

  it("getExpenseById fetches single expense", async () => {
    const mockExpense = {
      id: "exp-1",
      title: "Office Stationery",
      category: "Office",
      amount: "150.50",
      date: "2025-05-01T10:00:00.000Z",
      createdAt: "2025-05-01T10:00:00.000Z",
    };

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { data: mockExpense } });

    const res = await getExpenseById("exp-1");
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/expenses/exp-1");
    expect(res.id).toBe("exp-1");
  });

  it("updateExpense patches existing expense", async () => {
    const mockUpdated = {
      id: "exp-1",
      title: "Updated Title",
      category: "Office",
      amount: "200.00",
      date: "2025-05-01T10:00:00.000Z",
      createdAt: "2025-05-01T10:00:00.000Z",
    };

    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { data: mockUpdated } });

    const res = await updateExpense("exp-1", { title: "Updated Title", amount: 200 });
    expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/admin/expenses/exp-1", {
      title: "Updated Title",
      amount: 200,
    });
    expect(res.title).toBe("Updated Title");
  });

  it("deleteExpense calls delete endpoint", async () => {
    const mockDeleted = {
      id: "exp-1",
      title: "Deleted Expense",
      category: "Office",
      amount: "150.50",
      date: "2025-05-01T10:00:00.000Z",
      createdAt: "2025-05-01T10:00:00.000Z",
    };

    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: { data: mockDeleted } });

    const res = await deleteExpense("exp-1");
    expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/admin/expenses/exp-1");
    expect(res.id).toBe("exp-1");
  });

  it("getMonthlyExpenseTotal fetches monthly aggregate", async () => {
    const mockMonthly = {
      year: 2025,
      month: 5,
      totalAmount: 3450.75,
      totalExpensesCount: 12,
    };

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { data: mockMonthly } });

    const res = await getMonthlyExpenseTotal(2025, 5);
    expect(apiClient.get).toHaveBeenCalledWith("/api/v1/admin/expenses/monthly-total", {
      params: { year: 2025, month: 5 },
    });
    expect(res.totalAmount).toBe(3450.75);
    expect(res.totalExpensesCount).toBe(12);
  });
});
